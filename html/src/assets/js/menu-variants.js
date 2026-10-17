// Entry for the five menu examples (menu-1…5.html): homepage sections plus the example's menu behaviour.
import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/header.css";
import "../styles/components/hero.css";
import "../styles/components/catalog.css";
import "../styles/components/footer.css";
import "../styles/components/dialogs.css";
import "../styles/components/menu-variants.css";
import { createIcons, ChevronDown, ChevronRight, ArrowRight, ArrowUpRight, LayoutGrid, X } from "lucide";
import { initHeroSlider } from "./components/hero-slider.js";
import { initCatalog } from "./components/catalog.js";
import { initStore } from "./components/store.js";
import { initDialogs, initMobileNav, refreshIcons } from "./components/ui.js";

const desktop = () => matchMedia("(min-width: 601px)").matches;
const hoverable = () => matchMedia("(hover: hover) and (min-width: 601px)").matches;

/**
 * Examples 1–4: one open panel at a time. Hover opens it on pointer devices (closes 160 ms after leaving),
 * the chevron button toggles it, ArrowDown opens it, Escape and an outside click close it.
 */
class DropdownMenu {
  constructor(root) {
    this.root = root;
    this.items = [...root.querySelectorAll("[data-mv-item]")].filter((item) => item.querySelector("[data-mv-panel]"));
    this.open = null;
    this.timer = null;
  }

  init() {
    this.items.forEach((item) => {
      const trigger = item.querySelector("[data-mv-trigger]");
      trigger.addEventListener("click", () => (this.open === item ? this.close() : this.show(item)));
      trigger.addEventListener("keydown", (event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); this.show(item); item.querySelector("[data-mv-panel] a")?.focus(); }
      });
      item.addEventListener("mouseenter", () => { if (hoverable()) { clearTimeout(this.timer); this.show(item); } });
      item.addEventListener("mouseleave", () => { if (hoverable()) this.timer = setTimeout(() => this.close(), 160); });
      this.initPanes(item);
    });
    this.root.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || !this.open) return;
      const trigger = this.open.querySelector("[data-mv-trigger]");
      this.close();
      trigger.focus();
    });
    this.root.addEventListener("focusout", (event) => { if (this.open && !this.open.contains(event.relatedTarget)) this.close(); });
    document.addEventListener("pointerdown", (event) => { if (this.open && !this.open.contains(event.target)) this.close(); });
    matchMedia("(min-width: 601px)").addEventListener("change", () => this.close());
  }

  show(item) {
    if (!desktop()) return;
    if (this.open && this.open !== item) this.close();
    this.open = item;
    item.classList.add("is-open");
    item.querySelector("[data-mv-trigger]").setAttribute("aria-expanded", "true");
    item.querySelector("[data-mv-panel]").hidden = false;
  }

  close() {
    clearTimeout(this.timer);
    if (!this.open) return;
    this.open.classList.remove("is-open");
    this.open.querySelector("[data-mv-trigger]").setAttribute("aria-expanded", "false");
    this.open.querySelector("[data-mv-panel]").hidden = true;
    this.open = null;
  }

  /** Example 2: hovering or focusing a subcategory shows its pane on the right. */
  initPanes(item) {
    const panel = item.querySelector("[data-mv-panes]");
    if (!panel) return;
    const select = (key) => {
      panel.querySelectorAll("[data-mv-pane]").forEach((link) => link.classList.toggle("is-active", link.dataset.mvPane === key));
      panel.querySelectorAll("[data-mv-pane-body]").forEach((pane) => { pane.hidden = pane.dataset.mvPaneBody !== key; });
    };
    panel.querySelectorAll("[data-mv-pane]").forEach((link) => {
      link.addEventListener("mouseenter", () => select(link.dataset.mvPane));
      link.addEventListener("focus", () => select(link.dataset.mvPane));
    });
  }
}

/** Example 5: the «Каталог» button opens a side panel; Escape, the overlay and the close button shut it. */
class CatalogDrawer {
  constructor(button) {
    this.button = button;
    this.drawer = document.querySelector("[data-mv5-drawer]");
    this.overlay = document.querySelector("[data-mv5-overlay]");
  }

  init() {
    this.button.addEventListener("click", () => this.toggle(true));
    this.overlay.addEventListener("click", () => this.toggle(false));
    this.drawer.querySelector("[data-mv5-close]").addEventListener("click", () => this.toggle(false));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !this.drawer.hidden) this.toggle(false);
      if (event.key === "Tab" && !this.drawer.hidden) this.trap(event);
    });
  }

  toggle(open) {
    this.drawer.hidden = !open;
    this.overlay.hidden = !open;
    this.button.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
    (open ? this.drawer.querySelector("[data-mv5-close]") : this.button).focus();
  }

  trap(event) {
    const targets = [...this.drawer.querySelectorAll("a[href], button, summary")].filter((element) => element.offsetParent !== null);
    const first = targets[0];
    const last = targets[targets.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
}

initHeroSlider();
initCatalog();
initStore();
initDialogs();
initMobileNav();
refreshIcons();
createIcons({ icons: { ChevronDown, ChevronRight, ArrowRight, ArrowUpRight, LayoutGrid, X } });
document.querySelectorAll("[data-mv]").forEach((root) => new DropdownMenu(root).init());
const drawerButton = document.querySelector("[data-mv5-open]");
if (drawerButton) new CatalogDrawer(drawerButton).init();
