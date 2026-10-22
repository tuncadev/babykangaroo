import { escapeHtml, refreshIcons } from "./ui.js";
import { store } from "./store.js";
import { cartLines, cartSubtotal, saveCheckoutInfo, money } from "./checkout-store.js";

const officeOptions = {
  kyiv: ["Відділення №1 · вул. Хрещатик, 22", "Поштомат №5757 · просп. Перемоги, 45"],
  lviv: ["Відділення №3 · вул. Городоцька, 355", "Поштомат №2201 · вул. Личаківська, 8"],
  odesa: ["Відділення №2 · вул. Дерибасівська, 12"],
  dnipro: ["Відділення №1 · просп. Дмитра Яворницького, 48"],
  kharkiv: ["Відділення №4 · вул. Сумська, 41"],
};

class DeliveryPage {
  constructor(root) {
    this.root = root;
    this.form = root.querySelector("[data-delivery-form]");
    this.form.addEventListener("change", (event) => this.handleChange(event));
    this.form.addEventListener("input", (event) => this.clearFieldError(event.target));
    this.form.addEventListener("submit", (event) => this.handleSubmit(event));
    this.renderSummary();
    this.setDeliveryMethod("branch");
  }

  renderSummary() {
    const lines = cartLines();
    if (!lines.length) {
      location.assign("cart.html");
      return;
    }
    const subtotal = cartSubtotal(lines);
    const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
    this.root.querySelector("[data-delivery-items]").innerHTML = lines
      .map(
        ({ product, quantity: itemQuantity }) =>
          `<article class="checkout-summary-item"><img src="${product.image}" alt="${escapeHtml(product.name)}" /><div><span>${escapeHtml(product.categoryLabel)}</span><strong>${escapeHtml(product.name)}</strong><small>${itemQuantity} × ${money(product.price)}</small></div><strong>${money(product.price * itemQuantity)}</strong></article>`,
      )
      .join("");
    this.root.querySelector("[data-delivery-count]").textContent = `${quantity} товар${quantity === 1 ? "" : "и"}`;
    this.root.querySelector("[data-delivery-subtotal]").textContent = money(subtotal);
    this.root.querySelector("[data-delivery-total]").textContent = money(subtotal);
    store.renderCounts();
  }

  handleChange(event) {
    if (event.target.name === "deliveryMethod") this.setDeliveryMethod(event.target.value);
    if (event.target.name === "branchCity") this.populateOffices(event.target.value);
    this.clearFieldError(event.target);
  }

  setDeliveryMethod(method) {
    this.root.querySelectorAll(".delivery-method").forEach((label) => {
      label.classList.toggle("is-selected", label.querySelector("input").value === method);
    });
    this.root.querySelectorAll("[data-delivery-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.deliveryPanel !== method;
    });
    const isCourier = method === "courier";
    ["courierCity", "street", "building"].forEach((name) => {
      if (this.form.elements[name]) this.form.elements[name].required = isCourier;
    });
    ["branchCity", "branchOffice"].forEach((name) => {
      this.form.elements[name].required = !isCourier;
    });
    const label = this.root.querySelector("[data-delivery-method-label]");
    if (label) label.textContent = isCourier ? "Кур’єрська доставка" : "Відділення Нової пошти";
  }

  populateOffices(city) {
    const select = this.form.elements.branchOffice;
    const options = officeOptions[city] || [];
    select.innerHTML = [
      `<option value="">${options.length ? "Обери відділення або поштомат" : "Спочатку обери місто"}</option>`,
      ...options.map((label, index) => `<option value="${city}-${index + 1}">${label}</option>`),
    ].join("");
  }

  clearFieldError(field) {
    if (!field.matches("input, select, textarea")) return;
    const wrapper = field.closest(".checkout-field");
    wrapper?.classList.remove("has-error");
    const message = wrapper?.querySelector("[data-field-error]");
    if (message) message.textContent = "";
    field.removeAttribute("aria-invalid");
    this.describe(field, null);
  }

  // A field's hint (data-hint) stays linked; the error id is added while the message is shown.
  describe(field, errorId) {
    const ids = [errorId, field.dataset.hint].filter(Boolean).join(" ");
    if (ids) field.setAttribute("aria-describedby", ids);
    else field.removeAttribute("aria-describedby");
  }

  validateField(field) {
    if (!field.required || field.closest("[hidden]")) return true;
    const isValid = field.checkValidity() && field.value.trim() !== "";
    const wrapper = field.closest(".checkout-field");
    wrapper?.classList.toggle("has-error", !isValid);
    const message = wrapper?.querySelector("[data-field-error]");
    if (message) message.textContent = isValid ? "" : "Заповни це поле";
    // Link the message to the field while it is shown (WCAG 3.3.1).
    field.setAttribute("aria-invalid", String(!isValid));
    this.describe(field, !isValid && message?.id ? message.id : null);
    return isValid;
  }

  handleSubmit(event) {
    event.preventDefault();
    const requiredFields = [...this.form.querySelectorAll("[required]")];
    const invalidFields = requiredFields.filter((field) => !this.validateField(field));
    const firstInvalid = invalidFields[0];
    const status = this.root.querySelector("[data-delivery-status]");
    if (firstInvalid) {
      // Name the missing fields by their visible labels, without the asterisk.
      const names = invalidFields.map((field) => field.closest(".checkout-field")?.querySelector("span")?.textContent.replace("*", "").trim()).filter(Boolean);
      status.className = "checkout-form-status is-error";
      status.textContent = `Заповни: ${names.join(", ")}.`;
      firstInvalid.focus();
      return;
    }
    const data = new FormData(this.form);
    const method = data.get("deliveryMethod");
    saveCheckoutInfo({
      contact: {
        firstName: data.get("firstName"),
        lastName: data.get("lastName"),
        phone: data.get("phone"),
        email: data.get("email"),
      },
      delivery: {
        method,
        label: method === "courier" ? "Кур’єрська доставка" : "Відділення Нової пошти",
        address:
          method === "courier"
            ? `${data.get("courierCity")}, ${data.get("street")} ${data.get("building")}${data.get("apartment") ? ", кв. " + data.get("apartment") : ""}`
            : this.form.elements.branchOffice.selectedOptions[0]?.textContent || "",
        note: data.get("note") || "",
      },
    });
    status.className = "checkout-form-status is-success";
    status.textContent = "Дані доставки збережено. Переходимо до оплати…";
    location.assign("payment.html");
  }
}

export function initDeliveryPage() {
  const root = document.querySelector("[data-delivery-page]");
  if (root) {
    new DeliveryPage(root);
    refreshIcons();
  }
}
