// Entry for the Instagram landing pages (landing-1…10.html) and their index (landings.html).
import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/header.css";
import "../styles/components/dialogs.css";
import "../styles/components/product-templates.css";
import "../styles/components/footer.css";
import "../styles/components/landing.css";
import { initStore } from "./components/store.js";
import { initDialogs, initMobileNav, refreshIcons } from "./components/ui.js";
import { LandingTabs } from "./components/landing-tabs.js";

initStore();
initDialogs();
initMobileNav();
document.querySelectorAll("[data-lp-tabs]").forEach((root) => new LandingTabs(root).init());
refreshIcons();
