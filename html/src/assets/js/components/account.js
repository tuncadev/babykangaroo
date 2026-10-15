// Demonstration behaviour for the static customer-account pages. Sign-in,
// profile, password and address actions only show the intended UI states;
// the headless storefront replaces them with WooCommerce customer requests.
import { products } from "../../data/catalog.js";
import { store } from "./store.js";
import { renderProductCard } from "./product-card.js";
import { openDialog, refreshIcons, toast } from "./ui.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fieldError(input, message) {
  const field = input.closest(".checkout-field");
  field?.classList.toggle("has-error", Boolean(message));
  const slot = field?.querySelector("[data-field-error]");
  if (slot) slot.textContent = message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
}

// Required, email, min-length and repeat-password checks shared by every form.
function validate(form) {
  let first = null;
  form.querySelectorAll("input[required], input[data-password-repeat]").forEach((input) => {
    const value = input.value.trim();
    let message = "";
    if (input.type === "checkbox") {
      if (!input.checked) message = "Потрібна ваша згода";
    } else if (!value && input.required) message = "Заповніть це поле";
    else if (input.type === "email" && !emailPattern.test(value)) message = "Перевірте email";
    else if (input.minLength > 0 && value.length < input.minLength) message = `Щонайменше ${input.minLength} символів`;
    else if (input.dataset.passwordRepeat !== undefined) {
      const next = form.querySelector("[data-password-meter]");
      if (next && value !== next.value) message = "Паролі не збігаються";
    }
    if (input.type === "checkbox") input.closest(".account-check")?.classList.toggle("has-error", Boolean(message));
    else fieldError(input, message);
    if (message && !first) first = input;
  });
  first?.focus();
  return !first;
}

function initPasswordFields() {
  document.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-password-toggle]");
    if (!toggle) return;
    const input = toggle.parentElement.querySelector("input");
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    toggle.setAttribute("aria-label", show ? "Сховати пароль" : "Показати пароль");
    toggle.innerHTML = `<i data-lucide="${show ? "eye-off" : "eye"}"></i>`;
    refreshIcons();
  });
  document.querySelectorAll("[data-password-meter]").forEach((input) => {
    const meter = input.closest("form").querySelector("[data-password-strength]");
    if (!meter) return;
    const labels = ["Щонайменше 8 символів", "Слабкий пароль", "Непоганий пароль", "Надійний пароль"];
    input.addEventListener("input", () => {
      const value = input.value;
      const score = value.length < 8 ? 0 : 1 + Number(/\d/.test(value) && /[a-zа-яї]/i.test(value)) + Number(value.length >= 12 || /[^\w\s]/.test(value));
      meter.dataset.score = String(score);
      meter.querySelector("small").textContent = labels[score];
    });
  });
}

function initAuth() {
  const root = document.querySelector("[data-auth]");
  if (!root) return;
  const tabs = [...root.querySelectorAll("[data-auth-tab]")];
  const panels = [...root.querySelectorAll("[data-auth-panel]")];
  const show = (name) => {
    panels.forEach((panel) => (panel.hidden = panel.dataset.authPanel !== name));
    tabs.forEach((tab) => {
      const selected = tab.dataset.authTab === (name === "reset" ? "login" : name);
      tab.setAttribute("aria-selected", selected);
      tab.tabIndex = selected ? 0 : -1;
    });
    root.dataset.view = name;
    root.querySelector(`[data-auth-panel="${name}"] input`)?.focus({ preventScroll: true });
  };
  if (location.hash === "#register") show("register");
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => show(tab.dataset.authTab));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      const next = tabs[(index + 1) % tabs.length];
      next.focus();
      show(next.dataset.authTab);
    });
  });
  root.addEventListener("click", (event) => {
    const link = event.target.closest("[data-auth-show]");
    if (link) show(link.dataset.authShow);
  });
  panels.forEach((form) =>
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      const status = form.querySelector("[data-auth-status]");
      const view = form.dataset.authPanel;
      if (view === "reset") {
        status.textContent = "Якщо такий email зареєстровано, ми надіслали посилання (демо).";
        return;
      }
      status.textContent = view === "login" ? "Вхід виконано (демо). Переходимо до кабінету…" : "Кабінет створено (демо). Переходимо…";
      setTimeout(() => location.assign("/account.html"), 900);
    }),
  );
}

function renderWishlist() {
  document.querySelectorAll("[data-account-wishlist]").forEach((grid) => {
    const limit = Number(grid.dataset.limit) || Infinity;
    const saved = products.filter((product) => store.favorites.has(product.id)).slice(0, limit);
    grid.innerHTML = saved.map((product) => renderProductCard(product, { isFavorite: true })).join("");
    grid.hidden = !saved.length;
    const empty = grid.parentElement.querySelector("[data-account-wishlist-empty]");
    if (empty) empty.hidden = Boolean(saved.length);
  });
  document.querySelector("[data-wishlist-to-cart]")?.toggleAttribute("disabled", !store.favorites.size);
  refreshIcons();
  store.renderCounts();
}

function initWishlist() {
  if (!document.querySelector("[data-account-wishlist]")) return;
  renderWishlist();
  document.addEventListener("store:change", renderWishlist);
  document.querySelector("[data-wishlist-to-cart]")?.addEventListener("click", () => {
    store.favorites.forEach((id) => (store.cart[id] = Math.min((store.cart[id] || 0) + 1, 99)));
    store.save();
    toast("Обране додано до демонстраційного кошика");
  });
}

function initOrders() {
  const root = document.querySelector("[data-account-orders]");
  if (!root) return;
  const cards = [...root.querySelectorAll("[data-order-card]")];
  const empty = root.querySelector("[data-orders-empty]");
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-order-filter]");
    if (!button) return;
    const filter = button.dataset.orderFilter;
    root.querySelectorAll(".account-chips [data-order-filter]").forEach((chip) => {
      const active = chip.dataset.orderFilter === filter;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", active);
    });
    let visible = 0;
    cards.forEach((card) => {
      card.hidden = filter !== "all" && card.dataset.orderGroup !== filter;
      if (!card.hidden) visible += 1;
    });
    empty.hidden = visible > 0;
  });
}

function initOrderActions() {
  document.addEventListener("click", async (event) => {
    const copy = event.target.closest("[data-copy]");
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy);
        toast(`ТТН ${copy.dataset.copy} скопійовано`);
      } catch {
        toast(`ТТН: ${copy.dataset.copy}`);
      }
    }
    const reorder = event.target.closest("[data-reorder]");
    if (reorder) {
      const ids = reorder.dataset.reorder.split(",").filter((id) => products.some((product) => product.id === id));
      ids.forEach((id) => (store.cart[id] = Math.min((store.cart[id] || 0) + 1, 99)));
      store.save();
      toast(ids.length ? "Товари замовлення додано до кошика" : "Цих товарів зараз немає в каталозі");
    }
  });
}

class AddressBook {
  constructor(root) {
    this.root = root;
    this.list = root.querySelector("[data-address-list]");
    this.dialog = root.querySelector("[data-address-dialog]");
    this.form = root.querySelector("[data-address-form]");
    this.editing = null;
    root.addEventListener("click", (event) => this.onClick(event));
    this.form.addEventListener("change", () => this.syncMethod());
    this.form.addEventListener("submit", (event) => this.onSubmit(event));
  }
  onClick(event) {
    const card = event.target.closest("[data-address-card]");
    if (event.target.closest("[data-address-add]")) this.open(null);
    else if (event.target.closest("[data-address-edit]")) this.open(card);
    else if (event.target.closest("[data-address-default]")) this.makeDefault(card);
    else if (event.target.closest("[data-address-delete]")) {
      if (card.classList.contains("is-default")) return toast("Спочатку оберіть іншу основну адресу");
      card.remove();
      toast("Адресу видалено (демо)");
    }
  }
  makeDefault(card) {
    this.list.querySelectorAll("[data-address-card]").forEach((item) => item.classList.toggle("is-default", item === card));
    this.list.prepend(card);
    toast("Основну адресу змінено");
  }
  open(card) {
    this.editing = card;
    this.form.reset();
    this.form.querySelectorAll(".has-error").forEach((field) => field.classList.remove("has-error"));
    this.form.querySelectorAll("[data-field-error]").forEach((slot) => (slot.textContent = ""));
    const data = card ? JSON.parse(card.dataset.address) : null;
    if (data) {
      ["label", "recipient", "phone", "city", "line"].forEach((name) => (this.form.elements[name].value = data[name]));
      this.form.elements.method.value = data.method;
      this.form.elements.isDefault.checked = card.classList.contains("is-default");
    }
    this.root.querySelector("[data-address-dialog-title]").textContent = card ? "Змінити адресу" : "Нова адреса";
    this.syncMethod();
    openDialog(this.dialog);
  }
  syncMethod() {
    const courier = this.form.elements.method.value === "courier";
    this.form.querySelectorAll(".delivery-method").forEach((label) => label.classList.toggle("is-selected", label.querySelector("input").checked));
    this.root.querySelector("[data-address-line-label]").textContent = courier ? "Вулиця, будинок, квартира *" : "Відділення або поштомат *";
    this.form.elements.line.placeholder = courier ? "вул. Зелена, 12, кв. 4" : "Відділення №52";
  }
  onSubmit(event) {
    event.preventDefault();
    if (!validate(this.form)) return;
    const values = Object.fromEntries(new FormData(this.form));
    const data = { ...values, label: values.label.trim() || "Адреса", isDefault: Boolean(values.isDefault) };
    const card = this.editing || this.createCard();
    card.dataset.address = JSON.stringify(data);
    card.querySelector("[data-address-label]").textContent = data.label;
    card.querySelector("[data-address-recipient]").textContent = `${data.recipient}, ${data.phone}`;
    card.querySelector("[data-address-line]").textContent = `${data.city}, ${data.line}`;
    const courier = data.method === "courier";
    card.querySelector("header small").textContent = courier ? "Кур’єр Нової пошти" : "Відділення Нової пошти";
    card.querySelector(".address-icon").classList.toggle("address-icon--red", courier);
    card.querySelector(".address-icon").innerHTML = `<i data-lucide="${courier ? "house" : "store"}"></i>`;
    if (data.isDefault) this.makeDefault(card);
    this.dialog.close();
    refreshIcons();
    toast("Адресу збережено (демо)");
  }
  createCard() {
    const template = this.list.querySelector("[data-address-card]");
    const card = template.cloneNode(true);
    card.classList.remove("is-default");
    card.querySelector("[data-address-delete]").setAttribute("aria-label", "Видалити адресу");
    this.list.querySelector("[data-address-add]").before(card);
    return card;
  }
}

function initProfileForms() {
  document.querySelectorAll("[data-account-form]").forEach((form) => {
    if (form.dataset.accountForm === "notifications") {
      form.addEventListener("change", () => toast("Налаштування сповіщень збережено"));
      return;
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!validate(form)) return;
      if (form.dataset.accountForm === "password") form.reset();
      toast(form.dataset.accountForm === "password" ? "Пароль оновлено (демо)" : "Дані збережено (демо)");
    });
  });
  const dialog = document.querySelector("[data-delete-dialog]");
  document.querySelector("[data-account-delete]")?.addEventListener("click", () => openDialog(dialog));
  document.querySelector("[data-delete-confirm]")?.addEventListener("click", () => {
    dialog.close();
    toast("У демо акаунт не видаляється");
  });
}

function initLogout() {
  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-account-logout]")) return;
    toast("Ви вийшли з кабінету (демо)");
    setTimeout(() => location.assign("/account-login.html"), 900);
  });
}

// Clear field errors as soon as the shopper edits the field.
function initErrorReset() {
  document.addEventListener("input", (event) => {
    const input = event.target;
    if (input.matches?.(".checkout-field input") && input.getAttribute("aria-invalid") === "true") fieldError(input, "");
    if (input.matches?.(".account-check input")) input.closest(".account-check").classList.remove("has-error");
  });
}

export function initAccount() {
  if (!document.querySelector("[data-account-page]")) return;
  initPasswordFields();
  initAuth();
  initWishlist();
  initOrders();
  initOrderActions();
  initProfileForms();
  initLogout();
  initErrorReset();
  const book = document.querySelector("[data-address-book]");
  if (book) new AddressBook(book);
}
