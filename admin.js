document.addEventListener("DOMContentLoaded", () => {
  const config = window.DRINK_MENU_CONFIG;
  const loginPanel = document.getElementById("login-panel");
  const inventoryPanel = document.getElementById("inventory-panel");
  const loginForm = document.getElementById("login-form");
  const inventoryContainer = document.getElementById("admin-inventory");
  const logoutButton = document.getElementById("logout-button");
  const addDrinkButton = document.getElementById("add-drink-button");
  const wizard = document.getElementById("add-drink-modal");
  const wizardForm = document.getElementById("add-drink-form");
  const categorySelect = document.getElementById("drink-category");
  const newCategoryField = document.getElementById("new-category-field");
  const newCategoryInput = document.getElementById("new-category-name");
  const imageSelect = document.getElementById("drink-image");
  const imagePreview = document.getElementById("drink-image-preview");
  const message = document.getElementById("admin-message");
  let accessToken = null;
  let inventoryItems = [];
  let wizardStep = 1;

  if (!config?.supabaseUrl || !config?.publishableKey || !loginPanel || !inventoryPanel || !loginForm || !inventoryContainer || !logoutButton || !addDrinkButton || !wizard || !wizardForm || !categorySelect || !newCategoryField || !newCategoryInput || !imageSelect || !imagePreview || !message) {
    console.error("Required admin page elements or Supabase configuration are missing");
    if (message) message.textContent = "De beheerdersinstellingen ontbreken.";
    return;
  }

  loginForm.addEventListener("submit", signIn);
  logoutButton.addEventListener("click", signOut);
  addDrinkButton.addEventListener("click", openWizard);
  document.getElementById("wizard-close").addEventListener("click", closeWizard);
  document.getElementById("wizard-cancel").addEventListener("click", closeWizard);
  document.getElementById("wizard-next").addEventListener("click", nextWizardStep);
  document.getElementById("wizard-back").addEventListener("click", () => showWizardStep(1));
  categorySelect.addEventListener("change", updateNewCategoryVisibility);
  imageSelect.addEventListener("change", updateImagePreview);
  wizard.addEventListener("click", (event) => {
    if (event.target === wizard) closeWizard();
  });
  wizardForm.addEventListener("submit", createDrink);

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
      await Promise.all([loadInventory(), loadImages()]);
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
    inventoryItems = result.inventory;
    renderInventory(inventoryItems);
  }

  async function loadImages() {
    const response = await fetch("drink-images.json", { cache: "no-store" });
    if (!response.ok) throw new Error("De lijst met afbeeldingen kon niet worden geladen.");
    const images = await response.json();
    imageSelect.replaceChildren(new Option("Geen afbeelding", ""));
    images.forEach((image) => imageSelect.add(new Option(image.label, image.path)));
    updateImagePreview();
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

      const quantity = document.createElement("input");
      quantity.type = "number";
      quantity.name = "quantity";
      quantity.setAttribute("aria-label", `Nieuwe voorraad voor ${item.drink_name}`);
      quantity.min = "0";
      quantity.max = "10000";
      quantity.step = "1";
      quantity.value = String(item.remaining_quantity);
      quantity.required = true;

      const current = document.createElement("span");
      current.className = "inventory-current";
      current.textContent = `${item.remaining_quantity} beschikbaar`;

      const save = document.createElement("button");
      save.type = "submit";
      save.className = "secondary-button";
      save.textContent = "Opslaan";

      form.append(details, quantity, current, save);
      form.addEventListener("submit", saveInventoryRow);
      inventoryContainer.appendChild(form);
    }
  }

  function populateCategories() {
    categorySelect.replaceChildren(new Option("Kies een categorie", ""));
    [...new Set(inventoryItems.map((item) => item.category))]
      .sort((a, b) => a.localeCompare(b, "nl"))
      .forEach((category) => categorySelect.add(new Option(category, category)));
    categorySelect.add(new Option("Nieuwe categorie…", "__new__"));
  }

  function openWizard() {
    wizardForm.reset();
    populateCategories();
    newCategoryField.classList.add("hidden");
    newCategoryInput.required = false;
    imageSelect.value = "";
    updateImagePreview();
    showWizardStep(1);
    wizard.classList.remove("hidden");
    document.getElementById("drink-name").focus();
  }

  function closeWizard() {
    wizard.classList.add("hidden");
  }

  function updateNewCategoryVisibility() {
    const isNewCategory = categorySelect.value === "__new__";
    newCategoryField.classList.toggle("hidden", !isNewCategory);
    newCategoryInput.required = isNewCategory;
  }

  function updateImagePreview() {
    if (imageSelect.value) {
      imagePreview.src = imageSelect.value;
      imagePreview.classList.remove("hidden");
    } else {
      imagePreview.removeAttribute("src");
      imagePreview.classList.add("hidden");
    }
  }

  function nextWizardStep() {
    const nameInput = document.getElementById("drink-name");
    if (!nameInput.reportValidity()) return;
    if (!categorySelect.value) {
      categorySelect.setCustomValidity("Kies een categorie.");
      categorySelect.reportValidity();
      categorySelect.setCustomValidity("");
      return;
    }
    if (categorySelect.value === "__new__" && !newCategoryInput.reportValidity()) return;
    showWizardStep(2);
    document.getElementById("drink-description").focus();
  }

  function showWizardStep(step) {
    wizardStep = step;
    document.getElementById("wizard-step-label").textContent = `Stap ${step} van 2`;
    document.getElementById("wizard-step-details").classList.toggle("hidden", step !== 1);
    document.getElementById("wizard-step-details-extra").classList.toggle("hidden", step !== 2);
    document.getElementById("wizard-back").classList.toggle("hidden", step === 1);
    document.getElementById("wizard-next").classList.toggle("hidden", step === 2);
    document.getElementById("wizard-submit").classList.toggle("hidden", step !== 2);
  }

  async function createDrink(event) {
    event.preventDefault();
    if (wizardStep !== 2 || !wizardForm.reportValidity()) return;

    const formData = new FormData(wizardForm);
    const category = categorySelect.value === "__new__"
      ? String(formData.get("newCategory")).trim()
      : String(formData.get("category")).trim();
    const ingredients = String(formData.get("ingredients"))
      .split(/\r?\n/)
      .map((ingredient) => ingredient.trim())
      .filter(Boolean);
    const quantity = Number(formData.get("quantity"));
    if (!category || !Number.isInteger(quantity) || quantity < 0 || quantity > 10000) {
      setMessage("Controleer de categorie en voorraad.");
      return;
    }

    const submitButton = document.getElementById("wizard-submit");
    submitButton.disabled = true;
    setMessage("");
    try {
      const result = await callAdmin({
        action: "createDrink",
        drinkName: String(formData.get("name")).trim(),
        category,
        description: String(formData.get("description")).trim(),
        ingredients,
        image: String(formData.get("image") || ""),
        quantity
      });
      closeWizard();
      inventoryItems = [...inventoryItems, result.item].sort((a, b) =>
        a.category.localeCompare(b.category, "nl") || a.drink_name.localeCompare(b.drink_name, "nl"));
      renderInventory(inventoryItems);
      setMessage(`${result.item.drink_name} is toegevoegd.`);
    } catch (error) {
      console.error("Drink creation error:", error);
      if (error.status === 401 || error.status === 403) signOut();
      setMessage(error.message || "De drank kon niet worden toegevoegd.");
    } finally {
      submitButton.disabled = false;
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
    inventoryItems = [];
    inventoryPanel.classList.add("hidden");
    loginPanel.classList.remove("hidden");
    loginForm.reset();
    closeWizard();
    setMessage("Je bent afgemeld.");
  }

  function setMessage(text) {
    message.textContent = text;
  }
});
