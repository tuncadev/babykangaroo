import { money } from "../../data/catalog.js";
import { escapeHtml } from "./ui.js";

export function renderProductCard(
  product,
  { isFavorite = false, variant = "", showDescription = false, badge = "VIORINA DEKO" } = {},
) {
  const variantClass = variant ? ` product-card--${variant}` : "";
  const description = showDescription
    ? `<p class="product-card-description">${escapeHtml(product.description)}</p>`
    : "";
  return `<article class="product-card${variantClass}" data-product-id="${product.id}"><a class="product-card-link" href="/product.html?id=${encodeURIComponent(product.id)}" aria-label="Переглянути ${escapeHtml(product.name)}"></a><div class="product-media"><div class="product-image-button"><img src="${product.image}" alt="${escapeHtml(product.name)} — ${escapeHtml(product.color)}" width="450" height="450" loading="lazy" /></div><span class="product-badge">${escapeHtml(badge)}</span><button class="favorite-button" data-favorite="${product.id}" aria-pressed="${isFavorite}" aria-label="Додати в обране: ${escapeHtml(product.name)}"><i data-lucide="heart"></i></button></div><div class="product-info"><div class="product-meta"><span>${escapeHtml(product.categoryLabel)}</span><div class="swatches" aria-hidden="true">${product.swatches.map((color) => `<span style="background:${color}"></span>`).join("")}</div></div><h3>${escapeHtml(product.name)}</h3>${description}<div class="product-bottom"><span class="product-price"><small>від</small> ${money(product.price)}</span><button class="add-button" data-add="${product.id}" aria-label="Додати до кошика: ${escapeHtml(product.name)}"><i data-lucide="plus"></i></button></div></div></article>`;
}
