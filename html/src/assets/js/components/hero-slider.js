import { refreshIcons } from "./ui.js";

const AUTOPLAY_DELAY = 5000;

export function initHeroSlider() {
  const hero = document.querySelector("[data-hero-slider]");
  if (!hero) return;
  const slides = [...hero.querySelectorAll("[data-hero-slide]")];
  if (slides.length < 2) return;
  const find = (selector) => hero.querySelector(selector);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const autoplay = find("[data-slide-autoplay]");
  const progress = find("[data-slide-progress]");
  progress?.style.setProperty("--hero-interval", `${AUTOPLAY_DELAY}ms`);
  let index = 0;
  let paused = motion.matches;
  let hovered = false;
  let focused = false;
  let visible = true;
  let timer;
  let gesture;
  let suppressClick = false;

  function restartProgress(running) {
    if (!progress) return;
    progress.classList.remove("is-running");
    void progress.offsetWidth;
    progress.classList.toggle("is-running", running);
  }

  function schedule() {
    clearTimeout(timer);
    const running = !paused && !hovered && !focused && visible && !document.hidden;
    restartProgress(running);
    if (running) {
      timer = setTimeout(() => show(index + 1, false), AUTOPLAY_DELAY);
    }
  }

  function setAutoplayLabel() {
    autoplay.setAttribute("aria-label", paused ? "Увімкнути зміну слайдів" : "Призупинити зміну слайдів");
    autoplay.setAttribute("aria-pressed", String(paused));
    autoplay.innerHTML = `<i data-lucide="${paused ? "play" : "pause"}"></i>`;
    refreshIcons();
  }

  function show(nextIndex, manual = true) {
    index = (nextIndex + slides.length) % slides.length;
    slides.forEach((slide, slideIndex) => {
      const active = slideIndex === index;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
      slide.inert = !active;
    });
    find("[data-slide-number]").innerHTML = `${String(index + 1).padStart(2, "0")} <span>/ ${String(slides.length).padStart(2, "0")}</span>`;
    hero.querySelectorAll("[data-slide-to]").forEach((dot) => dot.setAttribute("aria-current", String(Number(dot.dataset.slideTo) === index)));
    if (manual) {
      paused = true;
      setAutoplayLabel();
      find("[data-slide-announcement]").textContent = `Слайд ${index + 1} з ${slides.length}: ${slides[index].dataset.slideName}`;
    }
    schedule();
  }

  find("[data-slide-previous]").addEventListener("click", () => show(index - 1));
  find("[data-slide-next]").addEventListener("click", () => show(index + 1));
  hero.querySelectorAll("[data-slide-to]").forEach((button) => button.addEventListener("click", () => show(Number(button.dataset.slideTo))));
  autoplay.addEventListener("click", () => {
    paused = !paused;
    setAutoplayLabel();
    schedule();
  });
  find("[data-slide-controls]").addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    show(event.key === "Home" ? 0 : event.key === "End" ? slides.length - 1 : index + (event.key === "ArrowRight" ? 1 : -1));
  });
  hero.addEventListener("mouseenter", () => { hovered = true; schedule(); });
  hero.addEventListener("mouseleave", () => { hovered = false; schedule(); });
  hero.addEventListener("focusin", () => { focused = true; schedule(); });
  hero.addEventListener("focusout", (event) => {
    focused = hero.contains(event.relatedTarget);
    schedule();
  });
  document.addEventListener("visibilitychange", schedule);
  motion.addEventListener("change", () => {
    if (motion.matches) paused = true;
    setAutoplayLabel();
    schedule();
  });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }, { threshold: 0.15 }).observe(hero);

  const scene = find("[data-slide-scene]");
  scene.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "touch") return;
    gesture = { x: event.clientX, y: event.clientY };
  });
  scene.addEventListener("pointerup", (event) => {
    if (!gesture) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressClick = true;
      show(index + (dx < 0 ? 1 : -1));
      setTimeout(() => { suppressClick = false; }, 400);
    }
  });
  scene.addEventListener("pointercancel", () => { gesture = null; });
  scene.addEventListener("click", (event) => {
    if (suppressClick) { event.preventDefault(); event.stopPropagation(); suppressClick = false; }
  }, true);
  setAutoplayLabel();
  schedule();
}
