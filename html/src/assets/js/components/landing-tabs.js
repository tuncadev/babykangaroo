/** Budget and age tabs on the landing pages: ARIA tabs with arrow-key navigation. */
export class LandingTabs {
  constructor(root) {
    this.tabs = [...root.querySelectorAll('[role="tab"]')];
    this.panels = this.tabs.map((tab) => root.querySelector(`#${tab.getAttribute("aria-controls")}`));
  }

  init() {
    this.tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => this.select(index));
      tab.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        const next = (index + step + this.tabs.length) % this.tabs.length;
        this.select(next);
        this.tabs[next].focus();
      });
    });
  }

  select(index) {
    this.tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      this.panels[i].hidden = i !== index;
    });
  }
}
