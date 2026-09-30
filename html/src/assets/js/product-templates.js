import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/product-templates.css";
import { createIcons, ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Blocks, BookOpen, Heart, MoonStar, Pause, Play, Plus, Sparkles } from "lucide";

const iconSet = { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Blocks, BookOpen, Heart, MoonStar, Pause, Play, Plus, Sparkles };
createIcons({ icons: iconSet });

const root = document.querySelector("[data-product-templates]") || document.querySelector(".bk-templates");
const slides = [...document.querySelectorAll("[data-hero-slide]")];
let active = 0;
let paused = false;
let timer;

function show(index, manual = true) {
  active = (index + slides.length) % slides.length;
  slides.forEach((slide, i) => {
    const visible = i === active;
    slide.classList.toggle("is-active", visible);
    slide.setAttribute("aria-hidden", String(!visible));
    slide.inert = !visible;
  });
  document.querySelectorAll("[data-slide-to]").forEach((button) => button.setAttribute("aria-current", String(Number(button.dataset.slideTo) === active)));
  const counter = document.querySelector("[data-slide-number]");
  if (counter) counter.innerHTML = `${String(active + 1).padStart(2, "0")} <span>/ ${String(slides.length).padStart(2, "0")}</span>`;
  if (manual) paused = true;
  schedule();
}
function schedule() {
  clearTimeout(timer);
  if (!paused && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setTimeout(() => show(active + 1, false), 7200);
}
document.querySelectorAll("[data-slide-to]").forEach((button) => button.addEventListener("click", () => show(Number(button.dataset.slideTo))));
document.querySelector("[data-slide-previous]")?.addEventListener("click", () => show(active - 1));
document.querySelector("[data-slide-next]")?.addEventListener("click", () => show(active + 1));
document.querySelector("[data-slide-autoplay]")?.addEventListener("click", (event) => {
  paused = !paused;
  event.currentTarget.setAttribute("aria-pressed", String(paused));
  event.currentTarget.setAttribute("aria-label", paused ? "Увімкнути зміну секцій" : "Призупинити зміну секцій");
  event.currentTarget.innerHTML = `<i data-lucide="${paused ? "play" : "pause"}"></i>`;
  createIcons({ icons: iconSet });
  schedule();
});
root?.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") show(active - 1);
  if (event.key === "ArrowRight") show(active + 1);
});
show(0, false);
