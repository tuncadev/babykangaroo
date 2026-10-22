import { products, money } from "../../data/catalog.js";
import { escapeHtml, refreshIcons, openDialog, toast } from "./ui.js";
const storageKey = "babykangaroo-design-demo-v1";
const knownIds = new Set(products.map((product) => product.id));
/** «Кошик, 2 товари»: starts with the visible label, then the visible badge digit (WCAG 2.5.3). */
function countLabel(label, count) {
  const tens = count % 100, units = count % 10;
  const noun = tens >= 11 && tens <= 14 ? "товарів" : units === 1 ? "товар" : units >= 2 && units <= 4 ? "товари" : "товарів";
  return `${label}, ${count} ${noun}`;
}
class DemoStore {
  constructor() {
    this.favorites = new Set();
    this.cart = {};
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
      this.favorites = new Set(
        (Array.isArray(saved.favorites) ? saved.favorites : []).filter((id) =>
          knownIds.has(id),
        ),
      );
      Object.entries(saved.cart || {}).forEach(([id, count]) => {
        if (knownIds.has(id) && Number.isInteger(count) && count > 0)
          this.cart[id] = Math.min(count, 99);
      });
    } catch {
      /* Storage is optional for a static preview. */
    }
  }
  save() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({ favorites: [...this.favorites], cart: this.cart }),
      );
    } catch {
      /* Continue in memory when storage is unavailable. */
    }
    this.renderCounts();
    document.dispatchEvent(new CustomEvent("store:change"));
  }
  renderCounts() {
    const counts = {
      cart: Object.values(this.cart).reduce((a, b) => a + b, 0),
      favorites: this.favorites.size,
    };
    document
      .querySelectorAll("[data-cart-count]")
      .forEach((el) => (el.textContent = counts.cart));
    document
      .querySelectorAll("[data-favorites-count]")
      .forEach((el) => (el.textContent = counts.favorites));
    // The badges are aria-hidden; the button name carries the count.
    document
      .querySelectorAll(".header-action[data-panel]")
      .forEach((el) =>
        el.setAttribute(
          "aria-label",
          countLabel(el.dataset.panel === "cart" ? "Кошик" : "Обране", counts[el.dataset.panel]),
        ),
      );
    document.querySelectorAll("[data-favorite]").forEach((el) => {
      const selected = this.favorites.has(el.dataset.favorite);
      const product = products.find((item) => item.id === el.dataset.favorite);
      el.setAttribute("aria-pressed", selected);
      el.setAttribute(
        "aria-label",
        `${selected ? "Прибрати з обраного" : "Додати в обране"}: ${product?.name || ""}`,
      );
    });
  }
  add(id) {
    if (!knownIds.has(id)) return;
    this.cart[id] = Math.min((this.cart[id] || 0) + 1, 99);
    this.save();
    toast("Меблі додано до демонстраційного кошика");
  }
  toggleFavorite(id) {
    if (!knownIds.has(id)) return;
    if (this.favorites.has(id)) this.favorites.delete(id);
    else this.favorites.add(id);
    this.save();
    toast(
      this.favorites.has(id)
        ? "Збережено у вашому обраному"
        : "Прибрано з обраного",
    );
  }
}
export const store = new DemoStore();
let panelType = "cart";
function renderPanel() {
  const favorite = panelType === "favorites";
  document.querySelector("#panel-title").textContent = favorite
    ? "Ваше обране"
    : "Ваш кошик";
  const selected = products.filter((product) =>
    favorite ? store.favorites.has(product.id) : store.cart[product.id],
  );
  const content = document.querySelector("[data-panel-content]");
  if (!selected.length) {
    content.innerHTML = `<div class="panel-empty"><i data-lucide="${favorite ? "heart" : "shopping-bag"}"></i><h3>${favorite ? "Тут житимуть улюбленці" : "Почнемо з маленької мрії?"}</h3><p>${favorite ? "Натисніть сердечко біля меблів, які вам сподобалися." : "Знайдіть меблі для вашої кімнати та додайте їх до кошика."}</p><button class="button button-dark" data-browse>До добірки <i data-lucide="arrow-right"></i></button></div>`;
  } else {
    content.innerHTML = selected
      .map(
        (product) =>
          `<article class="panel-item"><img src="${product.image}" alt="${escapeHtml(product.name)}"/><div><h3>${escapeHtml(product.name)}</h3><span class="product-price">${money(product.price)}</span><div class="panel-item-actions">${favorite ? `<button class="button button-dark" data-add="${product.id}">До кошика</button><button class="remove-button" data-favorite="${product.id}" aria-pressed="true">Прибрати</button>` : `<div class="quantity-control"><button data-quantity="${product.id}" data-delta="-1" aria-label="Зменшити кількість ${escapeHtml(product.name)}">−</button><span>${store.cart[product.id]}</span><button data-quantity="${product.id}" data-delta="1" ${store.cart[product.id] >= 99 ? "disabled" : ""} aria-label="Збільшити кількість ${escapeHtml(product.name)}">+</button></div><button class="remove-button" data-remove="${product.id}">Видалити</button>`}</div></div></article>`,
      )
      .join("");
    if (!favorite) {
      const total = selected.reduce(
        (sum, product) => sum + product.price * store.cart[product.id],
        0,
      );
      content.innerHTML += `<div class="panel-total"><span>Орієнтовна сума</span><strong>${money(total)}</strong></div><p class="panel-note">Це демонстраційний кошик. Замовлення й оплата ще недоступні. Остаточні ціни та комплектацію потрібно уточнити.</p>`;
    }
  }
  refreshIcons();
}
function quickview(id) {
  const product = products.find((item) => item.id === id);
  if (!product) return;
  document.querySelector("[data-quickview-content]").innerHTML =
    `<div class="quickview-body"><img class="quickview-image" src="${product.image}" alt="${escapeHtml(product.name)}"/><div class="quickview-details"><span class="eyebrow">VIORINA DEKO</span><h2 id="quickview-title">${escapeHtml(product.name)}</h2><p>${escapeHtml(product.description)}</p><p class="color-note">На фото: ${escapeHtml(product.color)}. Інші кольори потребують уточнення.</p><div class="product-price">${money(product.price)}</div><small>Орієнтовна ціна для демонстраційної добірки.</small><button class="button button-dark" data-add="${product.id}">До кошика <i data-lucide="shopping-bag"></i></button><button class="button button-outline" data-favorite="${product.id}" aria-pressed="${store.favorites.has(product.id)}">Зберегти в обране <i data-lucide="heart"></i></button></div></div>`;
  refreshIcons();
  store.renderCounts();
  openDialog(document.querySelector("[data-quickview-dialog]"));
}
export function initStore() {
  store.renderCounts();
  document.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target) return;
    if (target.dataset.add) store.add(target.dataset.add);
    if (target.dataset.favorite) store.toggleFavorite(target.dataset.favorite);
    if (target.dataset.quickview) quickview(target.dataset.quickview);
    if (target.dataset.panel) {
      panelType = target.dataset.panel;
      renderPanel();
      openDialog(document.querySelector("[data-side-panel]"));
    }
    if (target.dataset.quantity) {
      const id = target.dataset.quantity;
      store.cart[id] = Math.min(
        99,
        Math.max(0, (store.cart[id] || 0) + Number(target.dataset.delta)),
      );
      if (!store.cart[id]) delete store.cart[id];
      store.save();
    }
    if (target.dataset.remove) {
      delete store.cart[target.dataset.remove];
      store.save();
    }
    if (target.hasAttribute("data-browse")) {
      target.closest("dialog").close();
      document
        .querySelector("#collection")
        .scrollIntoView({ behavior: "smooth" });
    }
  });
  document.addEventListener("store:change", () => {
    if (document.querySelector("[data-side-panel]").open) {
      const focused = document.activeElement;
      const action = focused?.dataset.quantity
        ? `[data-quantity="${focused.dataset.quantity}"][data-delta="${focused.dataset.delta}"]`
        : focused?.dataset.favorite
          ? `[data-favorite="${focused.dataset.favorite}"]`
          : null;
      renderPanel();
      if (action)
        (
          document.querySelector(`[data-side-panel] ${action}`) ||
          document.querySelector("[data-side-panel] [data-close-dialog]")
        ).focus();
    }
  });
}
