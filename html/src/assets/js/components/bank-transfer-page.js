import { loadCheckoutInfo, money } from "./checkout-store.js";

function initBankTransferPage() {
  const root = document.querySelector("[data-bank-transfer-page]");
  if (!root) return;
  const { order } = loadCheckoutInfo();
  if (!order) {
    root.querySelector("[data-bank-order-note]").innerHTML =
      `Замовлення не знайдено. <a href="catalog-1.html">Перейти до каталогу</a>.`;
    root.querySelector("[data-bank-total]").textContent = "—";
    return;
  }
  root.querySelectorAll("[data-bank-order-id]").forEach((el) => (el.textContent = order.id));
  root.querySelector("[data-bank-total]").textContent = money(order.total);
  const purpose = root.querySelector("[data-bank-purpose]");
  if (purpose) purpose.textContent = `Оплата замовлення ${order.id}`;
}

export { initBankTransferPage };
