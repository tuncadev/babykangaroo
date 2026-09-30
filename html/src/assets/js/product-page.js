import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/header.css";
import "../styles/components/dialogs.css";
import "../styles/components/catalog-page.css";
import "../styles/components/product-templates.css";
import "../styles/components/product-detail.css";
import "../styles/components/footer.css";
import { initStore } from "./components/store.js";
import { initDialogs, initMobileNav, refreshIcons } from "./components/ui.js";
import { products, money } from "../data/catalog.js";

const page = document.querySelector("[data-product-page]");
const requestedId = new URLSearchParams(location.search).get("id");
const selectedProduct = products.find((product) => product.id === requestedId);
if (page && selectedProduct) {
  const detail = page.querySelector(".product-detail");
  const image = detail.querySelector(".product-detail__image-wrap img");
  const title = detail.querySelector("h1");
  const eyebrow = detail.querySelector(".eyebrow");
  const intro = detail.querySelector(".product-detail__intro");
  const price = detail.querySelector(".product-detail__price strong");
  const caption = detail.querySelector(".product-detail__caption");
  const favorite = detail.querySelector("[data-favorite]");
  const add = detail.querySelector("[data-add]");
  detail.dataset.productId = selectedProduct.id;
  image.src = selectedProduct.image;
  image.alt = `${selectedProduct.name} — ${selectedProduct.color}`;
  title.textContent = selectedProduct.name;
  eyebrow.textContent = selectedProduct.categoryLabel;
  intro.textContent = selectedProduct.description;
  price.textContent = money(selectedProduct.price);
  caption.textContent = `На фото: ${selectedProduct.color}. Кольори та комплектацію уточнюємо під час замовлення.`;
  favorite.dataset.favorite = selectedProduct.id;
  favorite.setAttribute("aria-label", `Додати ${selectedProduct.name} до обраного`);
  add.dataset.add = selectedProduct.id;
  document.title = `${selectedProduct.name} — BabyKangaroo`;
  detail.querySelectorAll(".product-detail__swatches button").forEach((swatch, index) => {
    swatch.style.setProperty("--swatch", selectedProduct.swatches[index] || selectedProduct.swatches[0]);
  });
}

initStore();
initDialogs();
initMobileNav();

const quantity = document.querySelector("[data-detail-quantity-value]");
document.querySelectorAll("[data-detail-quantity]").forEach((button) => {
  button.addEventListener("click", () => {
    quantity.value = Math.min(99, Math.max(1, Number(quantity.value || 1) + Number(button.dataset.detailQuantity)));
  });
});
quantity?.addEventListener("input", () => {
  quantity.value = quantity.value.replace(/[^0-9]/g, "").slice(0, 2);
  if (Number(quantity.value) > 99) quantity.value = "99";
});
document.querySelectorAll(".product-detail__swatches button").forEach((swatch) => {
  swatch.addEventListener("click", () => {
    document.querySelectorAll(".product-detail__swatches button").forEach((item) => item.classList.remove("is-selected"));
    swatch.classList.add("is-selected");
  });
});
refreshIcons();
