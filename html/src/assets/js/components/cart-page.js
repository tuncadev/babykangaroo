import { store } from "./store.js";
import { escapeHtml, refreshIcons } from "./ui.js";
import { cartLines, cartSubtotal, promoRate, money } from "./checkout-store.js";

class CartPage {
  constructor(root) {
    this.root = root;
    this.discountRate = 0;
    this.elements = {
      items: root.querySelector("[data-cart-items]"),
      empty: root.querySelector("[data-cart-empty]"),
      summary: root.querySelector("[data-order-summary]"),
      count: root.querySelector("[data-cart-heading-count]"),
      subtotal: root.querySelector("[data-cart-subtotal]"),
      discountRow: root.querySelector("[data-discount-row]"),
      discount: root.querySelector("[data-cart-discount]"),
      total: root.querySelector("[data-cart-total]"),
      promoForm: root.querySelector("[data-promo-form]"),
      promoMessage: root.querySelector("[data-promo-message]"),
    };
    this.elements.promoForm?.addEventListener("submit", (event) => this.applyPromo(event));
    document.addEventListener("store:change", () => this.render());
    this.render();
  }

  itemTemplate({ product, quantity }) {
    return `<article class="cart-item" data-cart-item="${product.id}"><button class="cart-item-image" data-quickview="${product.id}" aria-label="Дізнатися більше: ${escapeHtml(product.name)}"><img src="${product.image}" alt="${escapeHtml(product.name)} — ${escapeHtml(product.color)}" loading="lazy" /></button><div class="cart-item-details"><span class="cart-item-category">${escapeHtml(product.categoryLabel)}</span><h3><button data-quickview="${product.id}">${escapeHtml(product.name)}</button></h3><p class="cart-item-color">На фото: ${escapeHtml(product.color)}</p><button class="remove-button" type="button" data-remove="${product.id}">Видалити</button></div><div class="cart-item-actions"><strong class="product-price">${money(product.price * quantity)}</strong><div class="quantity-control"><button type="button" data-quantity="${product.id}" data-delta="-1" aria-label="Зменшити кількість ${escapeHtml(product.name)}">−</button><span>${quantity}</span><button type="button" data-quantity="${product.id}" data-delta="1" ${quantity >= 99 ? "disabled" : ""} aria-label="Збільшити кількість ${escapeHtml(product.name)}">+</button></div></div></article>`;
  }

  applyPromo(event) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("promo").trim();
    const rate = promoRate(code);
    this.discountRate = rate;
    this.elements.promoMessage.classList.toggle("is-success", Boolean(rate));
    this.elements.promoMessage.textContent = rate
      ? `Промокод ${code.toUpperCase()} застосовано · знижка ${rate * 100}%`
      : "Не вдалося знайти цей промокод";
    this.render();
  }

  render() {
    const lines = cartLines();
    const isEmpty = lines.length === 0;
    this.elements.items.hidden = isEmpty;
    this.elements.empty.hidden = !isEmpty;
    this.elements.summary.hidden = isEmpty;
    if (isEmpty) {
      refreshIcons();
      return;
    }
    this.elements.items.innerHTML = lines.map((line) => this.itemTemplate(line)).join("");
    const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
    const subtotal = cartSubtotal(lines);
    const discount = Math.round(subtotal * this.discountRate);
    this.elements.count.textContent = `${quantity} товар${quantity === 1 ? "" : "и"}`;
    this.elements.subtotal.textContent = money(subtotal);
    this.elements.discountRow.hidden = discount === 0;
    this.elements.discount.textContent = `−${money(discount)}`;
    this.elements.total.textContent = money(subtotal - discount);
    refreshIcons();
    store.renderCounts();
  }
}

export function initCartPage() {
  const root = document.querySelector("[data-cart-page]");
  if (root) new CartPage(root);
}
