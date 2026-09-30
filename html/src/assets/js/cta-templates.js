import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/product-templates.css";
import "../styles/components/cta-templates.css";
import {
  createIcons,
  ArrowDown,
  ArrowUpRight,
  Sparkles,
  ShieldCheck,
  Truck,
  HeartHandshake,
  MoonStar,
  Blocks,
  Armchair,
  CloudMoon,
} from "lucide";

const iconSet = {
  ArrowDown,
  ArrowUpRight,
  Sparkles,
  ShieldCheck,
  Truck,
  HeartHandshake,
  MoonStar,
  Blocks,
  Armchair,
  CloudMoon,
};
createIcons({ icons: iconSet });

document.querySelector("[data-cta-newsletter]")?.addEventListener("submit", (event) => {
  event.preventDefault();
  document.querySelector("[data-cta-newsletter-status]").textContent =
    "Дякуємо! Це демонстраційна форма — підписка ще не підключена.";
});
