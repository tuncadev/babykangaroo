import { products, money } from "../../data/catalog.js";
import { store } from "./store.js";

const checkoutKey = "babykangaroo-design-demo-checkout-v1";
const promoCodes = { KANGAROO10: 0.1 };

export function cartLines() {
  return Object.entries(store.cart)
    .map(([id, quantity]) => ({ product: products.find((item) => item.id === id), quantity }))
    .filter((line) => line.product);
}

export function cartSubtotal(lines = cartLines()) {
  return lines.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
}

export function cartQuantity(lines = cartLines()) {
  return lines.reduce((sum, { quantity }) => sum + quantity, 0);
}

export function promoRate(code) {
  return promoCodes[code.trim().toUpperCase()] || 0;
}

export function loadCheckoutInfo() {
  try {
    return JSON.parse(localStorage.getItem(checkoutKey) || "{}");
  } catch {
    return {};
  }
}

export function saveCheckoutInfo(patch) {
  const info = { ...loadCheckoutInfo(), ...patch };
  try {
    localStorage.setItem(checkoutKey, JSON.stringify(info));
  } catch {
    /* Continue in memory when storage is unavailable. */
  }
  return info;
}

export function placeOrder(status) {
  const lines = cartLines();
  const order = {
    id: `BK-${Date.now().toString().slice(-8)}`,
    total: cartSubtotal(lines),
    quantity: cartQuantity(lines),
    status,
    placedAt: new Date().toISOString(),
  };
  saveCheckoutInfo({ order });
  store.cart = {};
  store.save();
  return order;
}

export { money };
