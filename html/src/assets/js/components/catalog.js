import { products } from "../../data/catalog.js";
import { store } from "./store.js";
import { escapeHtml, refreshIcons } from "./ui.js";
import { renderProductCard } from "./product-card.js";
const params = new URLSearchParams(location.search);
const validCategories = new Set([
  "all",
  "beds",
  "rooms",
  "chairs",
  "mattresses",
]);
const state = {
  category: validCategories.has(params.get("category"))
    ? params.get("category")
    : "all",
  query: params.get("q") || "",
  sort: ["featured", "price-asc", "price-desc"].includes(params.get("sort"))
    ? params.get("sort")
    : "featured",
};
function render(updateUrl = true) {
  let matches = products.filter(
    (product) =>
      (state.category === "all" || product.category === state.category) &&
      `${product.name} ${product.categoryLabel} ${product.color}`
        .toLocaleLowerCase("uk")
        .includes(state.query.toLocaleLowerCase("uk").trim()),
  );
  if (state.sort !== "featured")
    matches.sort((a, b) =>
      state.sort === "price-asc" ? a.price - b.price : b.price - a.price,
    );
  document.querySelector("[data-product-grid]").innerHTML = matches
    .map((product) =>
      renderProductCard(product, { isFavorite: store.favorites.has(product.id) }),
    )
    .join("");
  document.querySelector("[data-empty]").hidden = matches.length !== 0;
  document.querySelector("[data-result-count]").textContent =
    `У добірці: ${matches.length}`;
  document.querySelectorAll("[data-filter]").forEach((button) => {
    const active = button.dataset.filter === state.category;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active);
  });
  const searchState = document.querySelector("[data-search-state]");
  searchState.hidden = !state.query;
  searchState.innerHTML = `<span>Пошук: «${escapeHtml(state.query)}»</span><button data-reset>Очистити пошук</button>`;
  document.querySelector("[data-search-form] input").value = state.query;
  document.querySelector("[data-sort]").value = state.sort;
  if (updateUrl) {
    const url = new URL(location.href);
    ["category", "q", "sort"].forEach((key) => url.searchParams.delete(key));
    if (state.category !== "all")
      url.searchParams.set("category", state.category);
    if (state.query) url.searchParams.set("q", state.query);
    if (state.sort !== "featured") url.searchParams.set("sort", state.sort);
    history.replaceState(null, "", url);
  }
  refreshIcons();
  store.renderCounts();
}
export function initCatalog() {
  render(false);
  document.addEventListener("click", (event) => {
    const filter = event.target.closest("[data-filter]");
    const category = event.target.closest("[data-category-link]");
    if (filter || category) {
      state.category = filter
        ? filter.dataset.filter
        : category.dataset.categoryLink;
      state.query = "";
      render();
    }
    if (event.target.closest("[data-reset]")) {
      state.category = "all";
      state.query = "";
      state.sort = "featured";
      render();
    }
  });
  document
    .querySelector("[data-search-form]")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      state.query = new FormData(event.currentTarget).get("search").trim();
      state.category = "all";
      render();
      document
        .querySelector("#collection")
        .scrollIntoView({ behavior: "smooth" });
    });
  document.querySelector("[data-sort]").addEventListener("change", (event) => {
    state.sort = event.target.value;
    render();
  });
}
