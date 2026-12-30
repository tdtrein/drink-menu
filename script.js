document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("modal");
  const modalClose = document.getElementById("modal-close");
  const reserveButton = document.getElementById("reserve-button");
  const nameModal = document.getElementById("name-modal");
  const nameForm = document.getElementById("name-form");
  const customerNameInput = document.getElementById("customer-name");
  const nameCancel = document.getElementById("name-cancel");
  const menu = document.getElementById("menu");
  const toast = document.getElementById("toast");
  const config = window.DRINK_MENU_CONFIG;

  let currentlyOpenDrink = null;
  let toastTimer = null;
  let reservationPending = false;
  const inventory = new Map();

  if (!modal || !modalClose || !reserveButton || !nameModal || !nameForm || !customerNameInput || !menu || !config?.supabaseUrl || !config?.publishableKey) {
    console.error("Required page elements or Supabase configuration are missing");
    if (menu) menu.textContent = "De menkinstellingen ontbreken.";
    return;
  }

  modalClose.addEventListener("click", closeModal);
  nameCancel.addEventListener("click", closeNameModal);
  nameModal.addEventListener("click", (event) => {
    if (event.target === nameModal) closeNameModal();
  });
  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!nameModal.classList.contains("hidden")) {
      closeNameModal();
    } else if (!modal.classList.contains("hidden")) {
      closeModal();
    }
  });
  reserveButton.addEventListener("click", openNameDialog);
  nameForm.addEventListener("submit", (event) => {
    event.preventDefault();
    reserveCurrentDrink(customerNameInput.value);
  });

  loadMenu();

  async function callFunction(body) {
    const response = await fetch(`${config.supabaseUrl}/functions/v1/drink-reservation`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.publishableKey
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

  async function loadMenu() {
    menu.textContent = "Menu laden…";
    try {
      const [menuResponse, inventoryResponse] = await Promise.all([
        fetch("drinks.json"),
        callFunction({ action: "inventory" })
      ]);
      if (!menuResponse.ok) throw new Error("Het menu kon niet worden geladen.");
      const menuData = Object.assign(Object.create(null), await menuResponse.json());
      const menuKeys = new Set(
        Object.entries(menuData).flatMap(([category, drinks]) =>
          drinks.map((drink) => drinkKey(category, drink.name)))
      );
      inventoryResponse.inventory.forEach((item) => {
        inventory.set(item.drink_key, item.remaining_quantity);
        if (menuKeys.has(item.drink_key)) return;
        if (!Object.hasOwn(menuData, item.category)) menuData[item.category] = [];
        menuData[item.category].push({
          name: item.drink_name,
          description: item.description || "",
          ingredients: item.ingredients || [],
          image: item.image || ""
        });
      });
      renderMenu(menuData);
    } catch (error) {
      console.error("Menu load error:", error);
      menu.textContent = "Het menu kon niet worden geladen. Controleer de Supabase-instelling en probeer opnieuw.";
    }
  }

  function drinkKey(category, name) {
    return `${category}::${name}`;
  }

  function renderMenu(data) {
    menu.innerHTML = "";

    for (const [categoryName, drinks] of Object.entries(data)) {
      const availableDrinks = drinks.filter((drink) =>
        remainingFor({ key: drinkKey(categoryName, drink.name) }) > 0
      );
      if (availableDrinks.length === 0) continue;

      const categoryHeader = document.createElement("button");
      categoryHeader.type = "button";
      categoryHeader.className = "category";
      categoryHeader.textContent = categoryName;

      const categoryContainer = document.createElement("div");
      categoryContainer.className = "category-content collapsed";
      categoryHeader.addEventListener("click", () => {
        const isOpen = categoryHeader.classList.toggle("open");
        categoryContainer.classList.toggle("collapsed", !isOpen);
      });

      for (const sourceDrink of availableDrinks) {
        const drink = {
          ...sourceDrink,
          category: categoryName,
          key: drinkKey(categoryName, sourceDrink.name)
        };
        const card = document.createElement("button");
        card.type = "button";
        card.className = "drink";
        card.dataset.drinkKey = drink.key;

        if (drink.image) {
          const image = document.createElement("img");
          image.className = "drink-image";
          image.src = drink.image;
          image.alt = "";
          image.loading = "lazy";
          card.appendChild(image);
        }

        const name = document.createElement("span");
        name.className = "drink-name";
        name.textContent = drink.name;
        card.appendChild(name);

        const status = document.createElement("span");
        status.className = "drink-status";
        card.appendChild(status);
        card.addEventListener("click", () => showDrink(drink));

        updateCard(card, drink);
        categoryContainer.appendChild(card);
      }

      menu.appendChild(categoryHeader);
      menu.appendChild(categoryContainer);
    }
  }

  function remainingFor(drink) {
    return inventory.get(drink.key) ?? 0;
  }

  function updateCard(card, drink) {
    const remaining = remainingFor(drink);
    if (remaining <= 0) {
      const categoryContainer = card.parentElement;
      card.remove();
      if (categoryContainer && !categoryContainer.querySelector(".drink")) {
        categoryContainer.previousElementSibling?.remove();
        categoryContainer.remove();
      }
      return;
    }

    const status = card.querySelector(".drink-status");
    status.textContent = remaining > 10 ? "Beschikbaar" : `${remaining} beschikbaar`;
  }

  function refreshCards(drink) {
    document.querySelectorAll(".drink").forEach((card) => {
      if (card.dataset.drinkKey === drink.key) updateCard(card, drink);
    });
  }

  function showDrink(drink) {
    currentlyOpenDrink = drink;
    modal.classList.remove("hidden");

    const title = document.getElementById("detail-title");
    const image = document.getElementById("detail-image");
    const status = document.getElementById("detail-status");
    const description = document.getElementById("detail-description");
    const ingredientsList = document.getElementById("detail-ingredients");
    const ingredientsSection = document.getElementById("ingredients-section");
    const emptyMessage = document.getElementById("detail-empty");
    const remaining = remainingFor(drink);

    title.textContent = drink.name;
    if (drink.image) {
      image.src = drink.image;
      image.alt = drink.name;
      image.style.display = "block";
    } else {
      image.removeAttribute("src");
      image.style.display = "none";
    }

    status.textContent = remaining <= 0
      ? "Niet beschikbaar"
      : remaining > 10
        ? "Nog beschikbaar"
        : `${remaining} nog beschikbaar`;
    if (drink.description) {
      description.textContent = drink.description;
      description.style.display = "block";
    } else {
      description.style.display = "none";
    }

    ingredientsList.innerHTML = "";
    if (drink.ingredients?.length) {
      ingredientsSection.style.display = "block";
      drink.ingredients.forEach((ingredient) => {
        const item = document.createElement("li");
        item.textContent = ingredient;
        ingredientsList.appendChild(item);
      });
    } else {
      ingredientsSection.style.display = "none";
    }

    emptyMessage.style.display = drink.description || drink.ingredients?.length ? "none" : "block";
    reserveButton.disabled = remaining === 0 || reservationPending;
    reserveButton.textContent = remaining === 0 ? "Niet beschikbaar" : "Kies dit drankje";
  }

  function openNameDialog() {
    if (!currentlyOpenDrink || remainingFor(currentlyOpenDrink) <= 0 || reservationPending) return;
    customerNameInput.value = "";
    nameModal.classList.remove("hidden");
    customerNameInput.focus();
  }

  function closeNameModal() {
    nameModal.classList.add("hidden");
    if (!modal.classList.contains("hidden")) reserveButton.focus();
  }

  async function reserveCurrentDrink(rawCustomerName) {
    if (!currentlyOpenDrink || reservationPending || remainingFor(currentlyOpenDrink) <= 0) return;
    const customerName = rawCustomerName.trim();
    if (!customerName) {
      customerNameInput.setCustomValidity("Vul je naam in.");
      customerNameInput.reportValidity();
      return;
    }
    customerNameInput.setCustomValidity("");

    reservationPending = true;
    const submitButton = nameForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Reserveren…";

    try {
      const drink = currentlyOpenDrink;
      const result = await callFunction({
        action: "reserve",
        drinkKey: drink.key,
        customerName
      });

      inventory.set(drink.key, result.remaining);
      refreshCards(drink);
      closeNameModal();
      showDrink(drink);
      showToast(result.telegramSent === false
        ? `${drink.name} gereserveerd, maar de melding kon niet worden verstuurd.`
        : `${drink.name} gereserveerd voor ${customerName}`);
    } catch (error) {
      console.error("Reservation error:", error);
      if (error.status === 409) {
        const drink = currentlyOpenDrink;
        inventory.set(drink.key, 0);
        refreshCards(drink);
        closeNameModal();
        showDrink(drink);
        showToast("Dit drankje is net niet meer beschikbaar.");
      } else {
        showToast("Reserveren is niet gelukt. Probeer het opnieuw.");
      }
    } finally {
      reservationPending = false;
      submitButton.disabled = false;
      submitButton.textContent = "Bevestig reservering";
      if (currentlyOpenDrink) showDrink(currentlyOpenDrink);
    }
  }

  function closeModal() {
    nameModal.classList.add("hidden");
    modal.classList.add("hidden");
    currentlyOpenDrink = null;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 3000);
  }
});
