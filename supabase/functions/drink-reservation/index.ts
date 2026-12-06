import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Missing Supabase server environment variables");
    return respond({ error: "Server configuration error" }, 500);
  }

  let payload: { action?: string; drinkKey?: string; customerName?: unknown };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid JSON body" }, 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  if (payload.action === "inventory") {
    const { data, error } = await supabase
      .from("drink_inventory")
      .select("drink_key, category, drink_name, initial_quantity, remaining_quantity")
      .order("category")
      .order("drink_name");

    if (error) {
      console.error("Inventory read failed:", error.message);
      return respond({ error: "Could not load drink availability" }, 500);
    }
    return respond({ inventory: data ?? [] });
  }

  if (payload.action !== "reserve" || typeof payload.drinkKey !== "string" || payload.drinkKey.length > 200) {
    return respond({ error: "Invalid reservation request" }, 400);
  }

  if (typeof payload.customerName !== "string") {
    return respond({ error: "Please provide your name" }, 400);
  }
  const customerName = payload.customerName
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!customerName || customerName.length > 100) {
    return respond({ error: "Name must be between 1 and 100 characters" }, 400);
  }

  const { data, error } = await supabase.rpc("reserve_drink", {
    p_drink_key: payload.drinkKey,
    p_customer_name: customerName
  });
  if (error) {
    console.error("Reservation RPC failed:", error.message);
    return respond({ error: "Reservation failed" }, 500);
  }
  if (!data?.ok) {
    const unavailable = data?.error === "unavailable";
    return respond({ error: unavailable ? "Drink is unavailable" : "Drink not found", remaining: data?.remaining ?? 0 }, unavailable ? 409 : 404);
  }

  let telegramSent = false;
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatId = Deno.env.get("TELEGRAM_CHAT_ID");
  if (!botToken || !chatId) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID function secret");
  } else {
    const message = [
      "🍹 Nieuwe drankbestelling",
      `Drankje: ${data.name} (${data.category})`,
      `Voor: ${data.customer_name}`,
      `Nog beschikbaar: ${data.remaining}`
    ].join("\n");

    try {
      const telegramResponse = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: message })
      });
      const telegramResult = await telegramResponse.json();
      telegramSent = telegramResponse.ok && telegramResult.ok === true;
      if (!telegramSent) console.error("Telegram sendMessage returned an error");
    } catch (telegramError) {
      console.error("Telegram notification failed:", telegramError);
    }
  }

  return respond({ ok: true, remaining: data.remaining, telegramSent });
});
