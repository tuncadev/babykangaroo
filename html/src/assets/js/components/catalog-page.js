import {
  products,
  categories,
  priceBuckets,
  colorFamily,
  colorFamilies,
} from "../../data/catalog.js";
import { store } from "./store.js";
import { escapeHtml, refreshIcons } from "./ui.js";
import { renderProductCard } from "./product-card.js";

const categoryIds = new Set(categories.map((category) => category.id));
const priceIds = new Set(priceBuckets.map((bucket) => bucket.id));
const colorIds = new Set(colorFamilies);
const sortOptions = new Set(["featured", "price-asc", "price-desc", "name"]);
const FACET_KEY = { category: "categories", color: "colors", price: "prices" };

function parseList(value, known) {
  return new Set(
    (value || "")
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => known.has(entry)),
  );
}

function priceBucketFor(product) {
  return priceBuckets.find(
    (bucket) => product.price >= bucket.min && product.price < bucket.max,
  );
}

/**
 * Generic faceted-catalog controller shared by every catalog page variant.
 * Each page opts into only the DOM hooks it renders (sidebar, rail, compact
 * toolbar, drawer, view toggle, ...); missing hooks are simply skipped.
 */
class CatalogPage {
  constructor(root) {
    this.root = root;
    const params = new URLSearchParams(location.search);
    this.state = {
      categories: parseList(params.get("category"), categoryIds),
      colors: parseList(params.get("color"), colorIds),
      prices: parseList(params.get("price"), priceIds),
      query: params.get("q") || "",
      sort: sortOptions.has(params.get("sort")) ? params.get("sort") : "featured",
      view: params.get("view") === "list" ? "list" : "grid",
    };
    this.wireFacetInputs();
    this.wireSearch();
    this.wireSort();
    this.wireDrawer();
    this.wireViewToggle();
    this.wireGroupToggles();
    this.wireReset();
    this.render(false);
  }

  matches(product) {
    const { categories: cats, colors, prices, query } = this.state;
    if (cats.size && !cats.has(product.category)) return false;
    if (colors.size && !colors.has(colorFamily(product.color))) return false;
    if (prices.size) {
      const bucket = priceBucketFor(product);
      if (!bucket || !prices.has(bucket.id)) return false;
    }
    if (query) {
      const haystack = `${product.name} ${product.categoryLabel} ${product.color}`
        .toLocaleLowerCase("uk");
      if (!haystack.includes(query.toLocaleLowerCase("uk").trim())) return false;
    }
    return true;
  }

  sorted(matches) {
    const list = [...matches];
    if (this.state.sort === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (this.state.sort === "price-desc") list.sort((a, b) => b.price - a.price);
    else if (this.state.sort === "name")
      list.sort((a, b) => a.name.localeCompare(b.name, "uk"));
    return list;
  }

  activeFilterCount() {
    return this.state.categories.size + this.state.colors.size + this.state.prices.size;
  }

  wireFacetInputs() {
    this.root.addEventListener("change", (event) => {
      const checkbox = event.target.closest("[data-facet]");
      if (checkbox) {
        const key = FACET_KEY[checkbox.dataset.facet];
        const set = this.state[key];
        if (checkbox.checked) set.add(checkbox.value);
        else set.delete(checkbox.value);
        this.render();
        return;
      }
      const select = event.target.closest("[data-facet-select]");
      if (select) {
        const key = FACET_KEY[select.dataset.facetSelect];
        this.state[key] = select.value ? new Set([select.value]) : new Set();
        this.render();
      }
    });
    this.root.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-facet-toggle]");
      if (!toggle) return;
      const key = FACET_KEY[toggle.dataset.facetToggle];
      const set = this.state[key];
      const value = toggle.dataset.value;
      const single = toggle.closest("[data-facet-mode='single']");
      if (single) {
        this.state[key] = set.has(value) && set.size === 1 ? new Set() : new Set([value]);
      } else if (set.has(value)) {
        set.delete(value);
      } else {
        set.add(value);
      }
      this.render();
    });
  }

  wireSearch() {
    const form = document.querySelector("[data-search-form]");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      this.state.query = new FormData(event.currentTarget).get("search").trim();
      this.render();
      this.root.scrollIntoView({ behavior: "smooth" });
    });
  }

  wireSort() {
    this.root
      .querySelector("[data-sort]")
      ?.addEventListener("change", (event) => {
        this.state.sort = event.target.value;
        this.render();
      });
  }

  wireDrawer() {
    const panel = this.root.querySelector("[data-filter-panel]");
    if (!panel) return;
    const overlay = this.root.querySelector("[data-filter-overlay]");
    const open = () => {
      panel.classList.add("is-open");
      overlay?.classList.add("is-open");
      document.body.classList.add("filters-open");
    };
    const close = () => {
      panel.classList.remove("is-open");
      overlay?.classList.remove("is-open");
      document.body.classList.remove("filters-open");
    };
    this.root
      .querySelectorAll("[data-filter-open]")
      .forEach((button) => button.addEventListener("click", open));
    this.root
      .querySelectorAll("[data-filter-close]")
      .forEach((button) => button.addEventListener("click", close));
    overlay?.addEventListener("click", close);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  }

  wireViewToggle() {
    const buttons = this.root.querySelectorAll("[data-view-toggle]");
    if (!buttons.length) return;
    buttons.forEach((button) =>
      button.addEventListener("click", () => {
        this.state.view = button.dataset.viewToggle;
        this.render();
      }),
    );
  }

  wireGroupToggles() {
    this.root.querySelectorAll("[data-group-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const group = button.closest(".filter-group");
        const open = button.getAttribute("aria-expanded") !== "true";
        button.setAttribute("aria-expanded", String(open));
        group?.classList.toggle("is-open", open);
      });
    });
  }

  wireReset() {
    this.root.addEventListener("click", (event) => {
      if (!event.target.closest("[data-reset], [data-clear-all]")) return;
      this.state.categories = new Set();
      this.state.colors = new Set();
      this.state.prices = new Set();
      this.state.query = "";
      this.render();
    });
  }

  renderControls() {
    this.root.querySelectorAll("[data-facet]").forEach((input) => {
      const key = FACET_KEY[input.dataset.facet];
      input.checked = this.state[key].has(input.value);
    });
    this.root.querySelectorAll("[data-facet-select]").forEach((select) => {
      const key = FACET_KEY[select.dataset.facetSelect];
      const [only] = this.state[key];
      select.value = this.state[key].size === 1 ? only : "";
    });
    this.root.querySelectorAll("[data-facet-toggle]").forEach((button) => {
      const key = FACET_KEY[button.dataset.facetToggle];
      button.setAttribute("aria-pressed", this.state[key].has(button.dataset.value));
    });
    this.root.querySelectorAll("[data-view-toggle]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.viewToggle === this.state.view);
    });
    const count = this.activeFilterCount();
    this.root.querySelectorAll("[data-active-filter-count]").forEach((badge) => {
      badge.textContent = count ? `(${count})` : "";
    });
  }

  renderActiveFilters(matchCount) {
    const container = this.root.querySelector("[data-active-filters]");
    if (!container) return;
    const chips = [];
    this.state.categories.forEach((id) =>
      chips.push({
        key: "categories",
        value: id,
        label: categories.find((category) => category.id === id)?.title || id,
      }),
    );
    this.state.colors.forEach((id) => chips.push({ key: "colors", value: id, label: id }));
    this.state.prices.forEach((id) =>
      chips.push({
        key: "prices",
        value: id,
        label: priceBuckets.find((bucket) => bucket.id === id)?.label || id,
      }),
    );
    container.hidden = chips.length === 0;
    container.innerHTML = chips
      .map(
        (chip) =>
          `<button type="button" class="filter-chip" data-remove-filter data-remove-key="${chip.key}" data-remove-value="${chip.value}">${escapeHtml(chip.label)} <i data-lucide="x"></i></button>`,
      )
      .join("");
    if (chips.length) {
      container.innerHTML += `<button type="button" class="filter-chip filter-chip--clear" data-clear-all>Очистити все</button>`;
    }
    container.querySelectorAll("[data-remove-filter]").forEach((chip) => {
      chip.addEventListener("click", () => {
        this.state[chip.dataset.removeKey].delete(chip.dataset.removeValue);
        this.render();
      });
    });
    const mobileCount = this.root.querySelector("[data-mobile-count]");
    if (mobileCount) mobileCount.textContent = `(${matchCount})`;
  }

  render(updateUrl = true) {
    const matches = this.sorted(products.filter((product) => this.matches(product)));
    const grid = this.root.querySelector("[data-product-grid]");
    grid.classList.toggle("product-grid--list", this.state.view === "list");
    grid.innerHTML = matches
      .map((product) =>
        renderProductCard(product, {
          isFavorite: store.favorites.has(product.id),
          showDescription: true,
        }),
      )
      .join("");
    const empty = this.root.querySelector("[data-empty]");
    if (empty) empty.hidden = matches.length !== 0;
    this.root.querySelectorAll("[data-result-count]").forEach((el) => {
      el.textContent = `${matches.length} товар${matches.length === 1 ? "" : matches.length < 5 && matches.length > 0 ? "и" : "ів"}`;
    });
    const searchInput = document.querySelector("[data-search-form] input");
    if (searchInput) searchInput.value = this.state.query;
    const sortSelect = this.root.querySelector("[data-sort]");
    if (sortSelect) sortSelect.value = this.state.sort;
    this.renderControls();
    this.renderActiveFilters(matches.length);
    if (updateUrl) {
      const url = new URL(location.href);
      ["category", "color", "price", "q", "sort", "view"].forEach((key) =>
        url.searchParams.delete(key),
      );
      if (this.state.categories.size)
        url.searchParams.set("category", [...this.state.categories].join(","));
      if (this.state.colors.size)
        url.searchParams.set("color", [...this.state.colors].join(","));
      if (this.state.prices.size)
        url.searchParams.set("price", [...this.state.prices].join(","));
      if (this.state.query) url.searchParams.set("q", this.state.query);
      if (this.state.sort !== "featured") url.searchParams.set("sort", this.state.sort);
      if (this.state.view !== "grid") url.searchParams.set("view", this.state.view);
      history.replaceState(null, "", url);
    }
    refreshIcons();
    store.renderCounts();
  }
}

export function initCatalogPage() {
  const root = document.querySelector("[data-catalog-page]");
  if (!root) return;
  return new CatalogPage(root);
}
