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
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !serviceRoleKey || !publishableKey) {
    console.error("Missing Supabase server environment variables");
    return respond({ error: "Server configuration error" }, 500);
  }

  let payload: {
    action?: string;
    drinkKey?: string;
    drinkName?: unknown;
    category?: unknown;
    description?: unknown;
    ingredients?: unknown;
    image?: unknown;
    customerName?: unknown;
    quantity?: unknown;
  };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid JSON body" }, 400);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  if (payload.action === "adminInventory" || payload.action === "updateInventory" || payload.action === "createDrink") {
    const authorization = request.headers.get("Authorization");
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) return respond({ error: "Admin sign-in required" }, 401);

    const userClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
    if (userError || !userData.user?.email) {
      return respond({ error: "Admin sign-in required" }, 401);
    }

    const adminEmails = (Deno.env.get("ADMIN_EMAILS") ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    if (!adminEmails.includes(userData.user.email.toLowerCase())) {
      return respond({ error: "This account is not authorized to manage inventory" }, 403);
    }

    if (payload.action === "adminInventory") {
      const { data, error } = await supabase
        .from("drink_inventory")
        .select("drink_key, category, drink_name, initial_quantity, remaining_quantity, description, image, ingredients")
        .order("category")
        .order("drink_name");

      if (error) {
        console.error("Admin inventory read failed:", error.message);
        return respond({ error: "Could not load drink inventory" }, 500);
      }
      return respond({ inventory: data ?? [] });
    }

    if (payload.action === "createDrink") {
      const drinkName = typeof payload.drinkName === "string" ? payload.drinkName.trim() : "";
      const category = typeof payload.category === "string" ? payload.category.trim() : "";
      const description = typeof payload.description === "string" ? payload.description.trim() : "";
      const image = typeof payload.image === "string" ? payload.image.trim() : "";
      const quantity = payload.quantity;
      const ingredients = Array.isArray(payload.ingredients) &&
        payload.ingredients.every((ingredient) => typeof ingredient === "string")
        ? payload.ingredients.map((ingredient) => ingredient.trim()).filter(Boolean)
        : null;

      if (!drinkName || drinkName.length > 100 || !category || category.length > 80 ||
          /[\u0000-\u001f\u007f]/.test(drinkName) || /[\u0000-\u001f\u007f]/.test(category) ||
          description.length > 2000 || ingredients === null || ingredients.length > 30 ||
          ingredients.some((ingredient) => ingredient.length > 100) ||
          (image !== "" && !/^Images\/[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpg|jpeg|png|webp)$/i.test(image)) ||
          typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 0 || quantity > 10000) {
        return respond({ error: "Invalid drink details" }, 400);
      }

      const drinkKey = `${category}::${drinkName}`;
      if (drinkKey.length > 200) return respond({ error: "Drink name and category are too long" }, 400);

      const { data: item, error } = await supabase
        .from("drink_inventory")
        .insert({
          drink_key: drinkKey,
          category,
          drink_name: drinkName,
          description: description || null,
          ingredients,
          image: image || null,
          initial_quantity: quantity,
          remaining_quantity: quantity
        })
        .select("drink_key, category, drink_name, initial_quantity, remaining_quantity, description, image, ingredients")
        .single();

      if (error?.code === "23505") {
        return respond({ error: "A drink with this name already exists in this category" }, 409);
      }
      if (error) {
        console.error("Drink creation failed:", error.message);
        return respond({ error: "Could not add drink" }, 500);
      }
      return respond({ item }, 201);
    }

    if (typeof payload.drinkKey !== "string" || payload.drinkKey.length > 200 ||
        typeof payload.quantity !== "number" || !Number.isInteger(payload.quantity) ||
        payload.quantity < 0 || payload.quantity > 10000) {
      return respond({ error: "Invalid inventory update" }, 400);
    }

    const { data: item, error } = await supabase
      .from("drink_inventory")
      .update({
        initial_quantity: payload.quantity,
        remaining_quantity: payload.quantity,
        updated_at: new Date().toISOString()
      })
      .eq("drink_key", payload.drinkKey)
      .select("drink_key, category, drink_name, initial_quantity, remaining_quantity, description, image, ingredients")
      .maybeSingle();

    if (error) {
      console.error("Admin inventory update failed:", error.message);
      return respond({ error: "Could not update drink inventory" }, 500);
    }
    if (!item) return respond({ error: "Drink not found" }, 404);
    return respond({ item });
  }

  if (payload.action === "inventory") {
    const { data, error } = await supabase
      .from("drink_inventory")
      .select("drink_key, category, drink_name, initial_quantity, remaining_quantity, description, image, ingredients")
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
