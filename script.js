document.addEventListener("DOMContentLoaded", () => {
  const modal = document.getElementById("modal");
  const modalClose = document.getElementById("modal-close");
  const reserveButton = document.getElementById("reserve-button");
  const menu = document.getElementById("menu");
  const toast = document.getElementById("toast");
  const STORAGE_KEY = "drink-menu-reservations";

  let currentlyOpenDrink = null;
  let toastTimer = null;

  if (!modal || !modalClose || !reserveButton || !menu) {
    console.error("Required HTML elements not found");
    return;
  }

  modalClose.addEventListener("click", closeModal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) {
      closeModal();
    }
  });

  reserveButton.addEventListener("click", () => {
    if (!currentlyOpenDrink) return;

    if (getRemaining(currentlyOpenDrink) <= 0) {
      showToast("Dit drankje is niet meer beschikbaar.");
      return;
    }

    const reservations = getReservations();
    reservations[currentlyOpenDrink.name] = (reservations[currentlyOpenDrink.name] || 0) + 1;
    saveReservations(reservations);

    updateDrinkAvailability(currentlyOpenDrink);
    showDrink(currentlyOpenDrink);
    showToast(`${currentlyOpenDrink.name} gereserveerd`);
  });

  fetch("drinks.json")
    .then((response) => {
      if (!response.ok) throw new Error("Could not load drinks.json");
      return response.json();
    })
    .then((data) => renderMenu(data))
    .catch((error) => {
      console.error("JSON load error:", error);
      menu.textContent = "Het menu kon niet worden geladen.";
    });

  function renderMenu(data) {
    menu.innerHTML = "";

    for (const [categoryName, drinks] of Object.entries(data)) {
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

      for (const drink of drinks) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "drink";
        card.dataset.drinkName = drink.name;

        if (drink.image) {
          const image = document.createElement("img");
          image.className = "drink-image";
          image.src = drink.image;
          image.alt = "";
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

  function getInitialQuantity(drink) {
    return Number.isInteger(drink.quantity) ? drink.quantity : 4;
  }

  function getReservations() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function saveReservations(reservations) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(reservations));
  }

  function getReserved(drink) {
    return getReservations()[drink.name] || 0;
  }

  function getRemaining(drink) {
    return Math.max(0, getInitialQuantity(drink) - getReserved(drink));
  }

  function updateCard(card, drink) {
    const remaining = getRemaining(drink);
    const status = card.querySelector(".drink-status");

    card.classList.toggle("unavailable", remaining === 0);
    card.disabled = remaining === 0;
    status.textContent = remaining === 0
      ? "Niet beschikbaar"
      : `${remaining} beschikbaar`;
  }

  function updateDrinkAvailability(drink) {
    document.querySelectorAll(".drink").forEach((card) => {
      if (card.dataset.drinkName === drink.name) updateCard(card, drink);
    });
  }

  function showDrink(drink) {
    currentlyOpenDrink = drink;

    const title = document.getElementById("detail-title");
    const image = document.getElementById("detail-image");
    const status = document.getElementById("detail-status");
    const description = document.getElementById("detail-description");
    const ingredientsList = document.getElementById("detail-ingredients");
    const ingredientsSection = document.getElementById("ingredients-section");
    const emptyMessage = document.getElementById("detail-empty");

    modal.classList.remove("hidden");
    title.textContent = drink.name;

    if (drink.image) {
      image.src = drink.image;
      image.alt = drink.name;
      image.style.display = "block";
    } else {
      image.style.display = "none";
    }

    const remaining = getRemaining(drink);
    status.textContent = remaining === 0
      ? "Niet beschikbaar"
      : `${remaining} nog beschikbaar`;

    if (drink.description) {
      description.textContent = drink.description;
      description.style.display = "block";
    } else {
      description.style.display = "none";
    }

    ingredientsList.innerHTML = "";
    if (drink.ingredients && drink.ingredients.length > 0) {
      ingredientsSection.style.display = "block";
      drink.ingredients.forEach((ingredient) => {
        const item = document.createElement("li");
        item.textContent = ingredient;
        ingredientsList.appendChild(item);
      });
    } else {
      ingredientsSection.style.display = "none";
    }

    const hasExtraInfo = drink.description || (drink.ingredients && drink.ingredients.length > 0);
    emptyMessage.style.display = hasExtraInfo ? "none" : "block";

    reserveButton.disabled = remaining === 0;
    reserveButton.textContent = remaining === 0
      ? "Niet beschikbaar"
      : "Kies dit drankje";
  }

  function closeModal() {
    modal.classList.add("hidden");
    currentlyOpenDrink = null;
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
  }
});
