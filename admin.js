document.addEventListener("DOMContentLoaded", () => {
  const config = window.DRINK_MENU_CONFIG;
  const loginPanel = document.getElementById("login-panel");
  const inventoryPanel = document.getElementById("inventory-panel");
  const loginForm = document.getElementById("login-form");
  const inventoryContainer = document.getElementById("admin-inventory");
  const logoutButton = document.getElementById("logout-button");
  const message = document.getElementById("admin-message");
  let accessToken = null;

  if (!config?.supabaseUrl || !config?.publishableKey || !loginPanel || !inventoryPanel || !loginForm || !inventoryContainer || !logoutButton || !message) {
    console.error("Required admin page elements or Supabase configuration are missing");
    if (message) message.textContent = "De beheerdersinstellingen ontbreken.";
    return;
  }

  loginForm.addEventListener("submit", signIn);
  logoutButton.addEventListener("click", signOut);

  async function signIn(event) {
    event.preventDefault();
    const submitButton = loginForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    setMessage("");

    try {
      const response = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: config.publishableKey
        },
        body: JSON.stringify({
          email: document.getElementById("admin-email").value.trim(),
          password: document.getElementById("admin-password").value
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.access_token) {
        throw new Error(response.status === 400 || response.status === 401
          ? "Aanmelden mislukt. Controleer je gegevens en beheerdersrechten."
          : "Aanmelden is niet gelukt. Probeer het opnieuw.");
      }

      accessToken = result.access_token;
      await loadInventory();
      loginPanel.classList.add("hidden");
      inventoryPanel.classList.remove("hidden");
    } catch (error) {
      accessToken = null;
      console.error("Admin sign-in error:", error);
      setMessage(error.message || "Aanmelden is niet gelukt.");
    } finally {
      submitButton.disabled = false;
    }
  }

  async function loadInventory() {
    const result = await callAdmin({ action: "adminInventory" });
    renderInventory(result.inventory);
  }

  async function callAdmin(body) {
    const response = await fetch(`${config.supabaseUrl}/functions/v1/drink-reservation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.publishableKey,
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify(body)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || "De aanvraag is niet gelukt.");
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function renderInventory(inventory) {
    inventoryContainer.replaceChildren();

    for (const item of inventory) {
      const form = document.createElement("form");
      form.className = "inventory-row";
      form.dataset.drinkKey = item.drink_key;

      const details = document.createElement("div");
      details.className = "inventory-details";
      const name = document.createElement("strong");
      name.textContent = item.drink_name;
      const category = document.createElement("span");
      category.textContent = item.category;
      details.append(name, category);

      const quantityLabel = document.createElement("label");
      quantityLabel.className = "sr-only";
      quantityLabel.textContent = `Nieuwe voorraad voor ${item.drink_name}`;
      const quantity = document.createElement("input");
      quantity.type = "number";
      quantity.name = "quantity";
      quantity.min = "0";
      quantity.max = "10000";
      quantity.step = "1";
      quantity.value = String(item.remaining_quantity);
      quantity.required = true;
      quantityLabel.appendChild(quantity);

      const current = document.createElement("span");
      current.className = "inventory-current";
      current.textContent = `${item.remaining_quantity} beschikbaar`;

      const save = document.createElement("button");
      save.type = "submit";
      save.className = "secondary-button";
      save.textContent = "Opslaan";

      form.append(details, quantityLabel, current, save);
      form.addEventListener("submit", saveInventoryRow);
      inventoryContainer.appendChild(form);
    }
  }

  async function saveInventoryRow(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const quantity = Number(new FormData(form).get("quantity"));
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 10000) {
      setMessage("Voer een geheel aantal van 0 tot 10000 in.");
      return;
    }

    const saveButton = form.querySelector("button[type='submit']");
    saveButton.disabled = true;
    setMessage("");
    try {
      const result = await callAdmin({
        action: "updateInventory",
        drinkKey: form.dataset.drinkKey,
        quantity
      });
      form.querySelector(".inventory-current").textContent = `${result.item.remaining_quantity} beschikbaar`;
      form.querySelector("input[name='quantity']").value = String(result.item.remaining_quantity);
      setMessage(`Voorraad voor ${result.item.drink_name} bijgewerkt.`);
    } catch (error) {
      console.error("Inventory update error:", error);
      if (error.status === 401 || error.status === 403) signOut();
      setMessage(error.message || "Voorraad bijwerken is niet gelukt.");
    } finally {
      saveButton.disabled = false;
    }
  }

  function signOut() {
    accessToken = null;
    inventoryContainer.replaceChildren();
    inventoryPanel.classList.add("hidden");
    loginPanel.classList.remove("hidden");
    loginForm.reset();
    setMessage("Je bent afgemeld.");
  }

  function setMessage(text) {
    message.textContent = text;
  }
});
