import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/header.css";
import "../styles/components/dialogs.css";
import "../styles/components/catalog.css";
import "../styles/components/story.css";
import "../styles/components/footer.css";
import "../styles/components/error-page.css";
import { products } from "../data/catalog.js";
import { store, initStore } from "./components/store.js";
import { initDialogs, initMobileNav, refreshIcons } from "./components/ui.js";
import { renderProductCard } from "./components/product-card.js";

const grid = document.querySelector("[data-error-products]");
if (grid) {
  grid.innerHTML = products
    .slice(0, 3)
    .map((product) => renderProductCard(product, { isFavorite: store.favorites.has(product.id) }))
    .join("");
}
initStore();
initDialogs();
initMobileNav();
refreshIcons();
