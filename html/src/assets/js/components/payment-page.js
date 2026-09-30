import { escapeHtml, refreshIcons } from "./ui.js";
import { store } from "./store.js";
import { cartLines, cartSubtotal, loadCheckoutInfo, placeOrder, money } from "./checkout-store.js";

const destinations = {
  online: "payment-success.html",
  receipt: "thank-you.html",
  bank: "bank-transfer.html",
};
const statuses = { online: "paid", receipt: "cash-on-delivery", bank: "pending-bank-transfer" };

class PaymentPage {
  constructor(root) {
    this.root = root;
    this.form = root.querySelector("[data-payment-form]");
    this.total = 0;
    this.form.addEventListener("change", (event) => this.handleChange(event));
    this.form.addEventListener("submit", (event) => this.handleSubmit(event));
    this.renderSummary();
    this.renderReview();
    this.setPaymentMethod("online");
  }

  renderSummary() {
    const lines = cartLines();
    if (!lines.length) {
      location.assign("cart.html");
      return;
    }
    this.total = cartSubtotal(lines);
    const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
    this.root.querySelector("[data-payment-items]").innerHTML = lines
      .map(
        ({ product, quantity: itemQuantity }) =>
          `<article class="checkout-summary-item"><img src="${product.image}" alt="${escapeHtml(product.name)}" /><div><span>${escapeHtml(product.categoryLabel)}</span><strong>${escapeHtml(product.name)}</strong><small>${itemQuantity} × ${money(product.price)}</small></div><strong>${money(product.price * itemQuantity)}</strong></article>`,
      )
      .join("");
    this.root.querySelector("[data-payment-count]").textContent = `${quantity} товар${quantity === 1 ? "" : "и"}`;
    this.root.querySelector("[data-payment-subtotal]").textContent = money(this.total);
    this.root.querySelector("[data-payment-total]").textContent = money(this.total);
    store.renderCounts();
  }

  renderReview() {
    const { contact, delivery } = loadCheckoutInfo();
    const review = this.root.querySelector("[data-payment-review]");
    if (!contact || !delivery) {
      review.innerHTML = `<p class="checkout-review-missing">Дані доставки не знайдено. <a href="delivery.html">Повернись на крок доставки</a>.</p>`;
      return;
    }
    review.innerHTML = `<article class="payment-review-item"><span><i data-lucide="user"></i></span><div><small>Отримувач</small><strong>${escapeHtml(contact.firstName)} ${escapeHtml(contact.lastName)}</strong><p>${escapeHtml(contact.phone)} · ${escapeHtml(contact.email)}</p></div><a href="delivery.html" aria-label="Редагувати контактні дані">Редагувати</a></article><article class="payment-review-item"><span><i data-lucide="map-pin"></i></span><div><small>Доставка</small><strong>${escapeHtml(delivery.label)}</strong><p>${escapeHtml(delivery.address)}</p></div><a href="delivery.html" aria-label="Редагувати доставку">Редагувати</a></article>`;
    refreshIcons();
  }

  handleChange(event) {
    if (event.target.name === "paymentMethod") this.setPaymentMethod(event.target.value);
    if (event.target.name === "terms") {
      this.root.querySelector(".payment-consent").classList.remove("has-error");
      this.root.querySelector("[data-payment-status]").textContent = "";
    }
  }

  setPaymentMethod(method) {
    this.root.querySelectorAll(".payment-method").forEach((label) => {
      label.classList.toggle("is-selected", label.querySelector("input").value === method);
    });
    this.root.querySelectorAll("[data-payment-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.paymentPanel !== method;
    });
    const labels = {
      online: `Сплатити ${money(this.total)}`,
      receipt: "Підтвердити замовлення",
      bank: "Перейти до реквізитів",
    };
    this.root.querySelector("[data-payment-submit-label]").textContent = labels[method];
  }

  handleSubmit(event) {
    event.preventDefault();
    const consent = this.form.elements.terms;
    const status = this.root.querySelector("[data-payment-status]");
    if (!consent.checked) {
      this.root.querySelector(".payment-consent").classList.add("has-error");
      status.className = "checkout-form-status is-error";
      status.textContent = "Підтвердь згоду з умовами оформлення замовлення.";
      consent.focus();
      return;
    }
    const method = this.form.elements.paymentMethod.value;
    placeOrder(statuses[method]);
    location.assign(destinations[method]);
  }
}

export function initPaymentPage() {
  const root = document.querySelector("[data-payment-page]");
  if (root) new PaymentPage(root);
}
