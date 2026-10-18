// Flows of contact examples 2–5 on top of ContactForm (example 1 is the plain form).
// Each class listens to the form's cf:reason / cf:reset events and only changes what is shown.

/** Example 2: steps with progress; Enter and «Далі» validate the current step first. */
export class ContactWizard {
  constructor(form) {
    this.form = form;
    this.root = form.root;
    this.steps = [...this.root.querySelectorAll("[data-cv2-step]")];
    this.dots = [...this.root.querySelectorAll("[data-cv2-dot]")];
    this.back = this.root.querySelector("[data-cv2-back]");
    this.next = this.root.querySelector("[data-cv2-next]");
    this.send = this.root.querySelector("[data-cv2-submit]");
    this.status = this.root.querySelector("[data-cv2-status]");
    this.index = 0;
  }

  init() {
    this.next.addEventListener("click", () => this.forward());
    this.back.addEventListener("click", () => this.go(this.index - 1));
    this.root.querySelectorAll("[data-cv2-goto]").forEach((button) => button.addEventListener("click", () => this.go(Number(button.dataset.cv2Goto))));
    this.steps.forEach((step, index) => {
      const title = step.querySelector("[data-cv2-title]");
      title.id ||= `cv2-step-title-${index + 1}`;
    });
    // A pointer click on a reason moves on by itself (the items look like links); arrow keys only select.
    let pointer = false;
    this.steps[0].addEventListener("pointerdown", () => (pointer = true));
    this.steps[0].addEventListener("keydown", () => (pointer = false));
    this.root.addEventListener("change", (event) => {
      if (pointer && event.target.matches("[data-reason-input]") && this.index === 0) setTimeout(() => this.forward(), 150);
    });
    this.form.beforeSubmit = () => {
      if (this.index === this.steps.length - 1) return true;
      this.forward();
      return false;
    };
    this.root.addEventListener("cf:reset", () => this.go(0, { focus: false }));
    this.go(0, { focus: false });
  }

  forward() {
    const problems = this.form.validate(this.steps[this.index]);
    if (problems.length) {
      this.form.report(problems);
      return;
    }
    this.go(this.index + 1);
  }

  go(index, { focus = true } = {}) {
    if (index < 0 || index >= this.steps.length) return;
    this.index = index;
    this.form.clearErrors();
    this.steps.forEach((step, position) => (step.hidden = position !== index));
    this.dots.forEach((dot, position) => {
      dot.classList.toggle("is-done", position < index);
      if (position === index) dot.setAttribute("aria-current", "step");
      else dot.removeAttribute("aria-current");
    });
    const last = index === this.steps.length - 1;
    this.back.hidden = index === 0;
    this.next.hidden = last;
    this.send.hidden = !last;
    if (last) this.form.renderSummary(this.root.querySelector("[data-cv2-review]"));
    const title = this.steps[index].querySelector("[data-cv2-title]");
    this.status.textContent = `Крок ${index + 1} з ${this.steps.length}: ${title.textContent.trim()}`;
    this.root.querySelector("[data-cf-form]").setAttribute("aria-labelledby", title.id || "");
    if (focus) title.focus();
  }
}

/** Example 3: the chosen reason reveals the details; «Далі» checks them and reveals the contact questions. */
export class ContactChat {
  constructor(form) {
    this.form = form;
    this.root = form.root;
    this.details = this.root.querySelector("[data-cv3-stage='details']");
    this.contact = this.root.querySelector("[data-cv3-stage='contact']");
  }

  init() {
    // Scroll to the new questions only after a pointer click; arrow keys keep the reader on the quick replies.
    let pointer = false;
    const replies = this.root.querySelector(".cv3__replies");
    replies.addEventListener("pointerdown", () => (pointer = true));
    replies.addEventListener("keydown", () => (pointer = false));
    this.root.addEventListener("cf:reason", (event) => {
      this.details.hidden = !event.detail;
      if (!event.detail || event.detail.initial || !pointer) return;
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.details.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    });
    this.root.querySelector("[data-cv3-continue]").addEventListener("click", () => {
      const problems = this.form.validate(this.details);
      if (problems.length) {
        this.form.report(problems);
        return;
      }
      this.contact.hidden = false;
      this.root.querySelector("[data-cv3-continue]").hidden = true;
      this.root.querySelector("[data-cv3-contact-title]").focus();
    });
    this.root.addEventListener("cf:reset", () => {
      this.contact.hidden = true;
      this.details.hidden = true;
      this.root.querySelector("[data-cv3-continue]").hidden = false;
    });
  }
}

/**
 * Example 4: vertical tabs with roving focus (arrows, Home, End); a reason tab sets the hidden reason input.
 * The first tab, «AI-консультант», is a placeholder: it swaps the form for a «coming soon» panel and leaves the reason alone.
 */
export class ContactTabs {
  constructor(form) {
    this.form = form;
    this.root = form.root;
    this.tabs = [...this.root.querySelectorAll("[data-cv4-tab], [data-cv4-ai]")];
    this.panel = this.root.querySelector("[data-cv4-panel]");
    this.formArea = this.root.querySelector("[data-cv4-form-area]");
    this.aiPanel = this.root.querySelector("[data-cv4-ai-panel]");
    this.help = this.root.querySelector(".cv4__help");
  }

  init() {
    this.tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => this.select(index));
      tab.addEventListener("keydown", (event) => {
        const keys = { ArrowDown: index + 1, ArrowRight: index + 1, ArrowUp: index - 1, ArrowLeft: index - 1, Home: 0, End: this.tabs.length - 1 };
        if (!(event.key in keys)) return;
        event.preventDefault();
        this.select((keys[event.key] + this.tabs.length) % this.tabs.length, true);
      });
    });
    this.root.addEventListener("cf:reason", (event) => this.mark(event.detail?.id));
  }

  select(index, focus = false) {
    const tab = this.tabs[index];
    const ai = tab.hasAttribute("data-cv4-ai");
    this.formArea.hidden = ai;
    this.aiPanel.hidden = !ai;
    this.help.classList.toggle("is-ai", ai);
    if (ai) this.mark(null, tab);
    else if (tab.dataset.cv4Tab === this.form.reason) this.mark(this.form.reason);
    else this.form.setReason(tab.dataset.cv4Tab);
    if (focus) tab.focus();
  }

  mark(id, chosen = null) {
    this.tabs.forEach((tab) => {
      const selected = chosen ? tab === chosen : tab.dataset.cv4Tab === id;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) this.panel.setAttribute("aria-labelledby", tab.id);
    });
  }
}

/** Example 5: shortcuts pick a reason; the form opens with «Написати нам» (straight away for reasons without answers). */
export class ContactHelpFirst {
  constructor(form) {
    this.form = form;
    this.root = form.root;
    this.cta = this.root.querySelector("[data-cv5-cta]");
    this.rest = this.root.querySelector("[data-cv5-rest]");
    this.open = this.root.querySelector("[data-cv5-open]");
  }

  init() {
    this.root.querySelectorAll("[data-cv5-pick]").forEach((button) =>
      button.addEventListener("click", () => {
        this.form.setReason(button.dataset.cv5Pick);
        this.root.querySelector("[data-reason-input]").focus();
      }),
    );
    this.open.addEventListener("click", () => this.show(true));
    this.root.addEventListener("cf:reason", (event) => {
      const panel = event.detail && this.root.querySelector(`[data-reason-panel='${event.detail.id}']`);
      const hasAnswers = Boolean(panel?.querySelector("article"));
      this.cta.hidden = !hasAnswers;
      if (!event.detail) this.show(false);
      else if (!hasAnswers) this.show(true, false);
    });
    this.root.addEventListener("cf:reset", () => this.show(false));
  }

  show(open, focus = true) {
    this.rest.hidden = !open;
    this.open.setAttribute("aria-expanded", String(open));
    this.open.hidden = open;
    if (open && focus) this.root.querySelector("[data-cv5-rest-title]").focus();
  }
}
