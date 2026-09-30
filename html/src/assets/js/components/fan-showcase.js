import { products } from "../../data/catalog.js";
import { store } from "./store.js";
import { renderProductCard } from "./product-card.js";

const FAN_ITEMS = [
  { product: products[3], badge: "Місце для себе" },
  { product: products[1], badge: "М’яка спинка" },
  { product: products[0], badge: "Шухляди" },
  { product: products[2], badge: "Зберігання" },
];

export function initFanShowcase() {
  const grid = document.querySelector("[data-fan-grid]");
  if (!grid) return;
  grid.innerHTML = FAN_ITEMS.map(({ product, badge }) =>
    renderProductCard(product, { isFavorite: store.favorites.has(product.id), badge }),
  ).join("");
}
