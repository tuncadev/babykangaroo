import { loadCheckoutInfo, money } from "./checkout-store.js";

function initCheckoutResult() {
  const root = document.querySelector("[data-checkout-result]");
  if (!root) return;
  const { order } = loadCheckoutInfo();
  const idField = root.querySelector("[data-result-order-id]");
  const totalField = root.querySelector("[data-result-total]");
  if (order) {
    if (idField) idField.textContent = order.id;
    if (totalField) totalField.textContent = money(order.total);
  } else {
    if (idField) idField.textContent = "—";
    if (totalField) totalField.textContent = "—";
  }
}

export { initCheckoutResult };
