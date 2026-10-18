// Contact form shared by the five examples (contact-1…5.html): the chosen reason switches the fields,
// message label, attachment rules and side panels; client-side validation with an error summary;
// a demonstration success state. Markup: components/contact/*.ejs; texts come from data attributes.

import { refreshIcons } from "./ui.js";

const MB = 1024 * 1024;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const today = () => new Date().toISOString().slice(0, 10);
const cleanLabel = (element) =>
  (element?.textContent || "").replace("*", "").replace("(необовʼязково)", "").replace(/\s+/g, " ").trim();
const fileSize = (bytes) => `${(bytes / MB).toLocaleString("uk-UA", { maximumFractionDigits: 1 })} МБ`;
const CHANNEL_TEXT = { "Дзвінок": "дзвінком", "SMS або месенджер": "повідомленням", "E-mail": "листом на e-mail" };

/** Attachments for the current reason: limits, previews, drag and drop, removal with focus kept in the list. */
class Attachments {
  constructor(form, announce) {
    this.root = form.querySelector("[data-cf-attach]");
    this.announce = announce;
    this.files = [];
    this.config = { max: 0, min: 0, accept: "", mb: 0 };
    if (!this.root) return;
    this.input = this.root.querySelector("[data-cf-files]");
    this.list = this.root.querySelector("[data-cf-file-list]");
    this.drop = this.root.querySelector("[data-cf-drop]");
    this.error = this.root.querySelector(".cf-error");
    this.input.addEventListener("change", () => this.add([...this.input.files]));
    this.drop.addEventListener("dragover", (event) => { event.preventDefault(); this.drop.classList.add("is-over"); });
    this.drop.addEventListener("dragleave", () => this.drop.classList.remove("is-over"));
    this.drop.addEventListener("drop", (event) => {
      event.preventDefault();
      this.drop.classList.remove("is-over");
      this.add([...event.dataTransfer.files]);
    });
    this.list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-cf-remove]");
      if (button) this.remove(Number(button.dataset.cfRemove));
    });
  }

  configure(fieldset) {
    if (!this.root) return;
    const data = fieldset?.dataset || {};
    this.config = { max: Number(data.attachMax || 0), min: Number(data.attachMin || 0), accept: data.attachAccept || "", mb: Number(data.attachMb || 0) };
    this.root.hidden = !this.config.max;
    this.input.accept = this.config.accept;
    this.root.querySelector("[data-cf-attach-label]").textContent = data.attachLabel || "Файли";
    this.root.querySelector("[data-cf-attach-hint]").textContent = data.attachHint || "";
    this.root.querySelector("[data-cf-attach-req]").hidden = !this.config.min;
    if (this.files.length) this.announce("Тема змінилася, додані файли прибрано.");
    this.clear();
  }

  accepts(file) {
    const types = this.config.accept.split(",").filter(Boolean);
    const extension = `.${file.name.split(".").pop().toLowerCase()}`;
    return !types.length || types.some((type) => type === file.type || type === extension || (type === "image/heic" && extension === ".heic"));
  }

  add(incoming) {
    const rejected = [];
    incoming.forEach((file) => {
      if (this.files.length >= this.config.max) rejected.push(`${file.name}: можна додати не більше ${this.config.max}`);
      else if (!this.accepts(file)) rejected.push(`${file.name}: цей формат не підходить`);
      else if (this.config.mb && file.size > this.config.mb * MB) rejected.push(`${file.name}: більше ${this.config.mb} МБ`);
      else this.files.push({ file, url: file.type.startsWith("image/") && file.type !== "image/heic" ? URL.createObjectURL(file) : "" });
    });
    this.render();
    this.showError(rejected.join(". "));
    const added = incoming.length - rejected.length;
    if (added) this.announce(`Додано файлів: ${added}. Усього: ${this.files.length} з ${this.config.max}.`);
  }

  remove(index) {
    const [removed] = this.files.splice(index, 1);
    if (removed?.url) URL.revokeObjectURL(removed.url);
    this.render();
    this.announce(`Файл ${removed.file.name} видалено.`);
    const buttons = this.list.querySelectorAll("[data-cf-remove]");
    (buttons[Math.min(index, buttons.length - 1)] || this.input).focus();
  }

  clear() {
    this.files.forEach((item) => item.url && URL.revokeObjectURL(item.url));
    this.files = [];
    this.render();
    this.showError("");
  }

  render() {
    this.list.innerHTML = "";
    this.files.forEach(({ file, url }, index) => {
      const item = document.createElement("li");
      const preview = url ? `<img src="${url}" alt="" />` : `<i data-lucide="file-text"></i>`;
      item.innerHTML = `${preview}<span><b></b><small>${fileSize(file.size)}</small></span><button type="button" data-cf-remove="${index}"><i data-lucide="x"></i></button>`;
      item.querySelector("b").textContent = file.name;
      item.querySelector("button").setAttribute("aria-label", `Видалити файл ${file.name}`);
      this.list.append(item);
    });
    this.list.hidden = !this.files.length;
    this.drop.classList.toggle("is-full", this.files.length >= this.config.max);
    // Keep the native input in step so a later real submit can send the same files.
    if (typeof DataTransfer !== "undefined") {
      const transfer = new DataTransfer();
      this.files.forEach(({ file }) => transfer.items.add(file));
      this.input.files = transfer.files;
    }
    refreshIcons();
  }

  showError(message) {
    this.error.textContent = message;
    this.error.hidden = !message;
    this.root.classList.toggle("has-error", Boolean(message));
  }

  /** Error text when the reason needs files and none were added. */
  validate() {
    if (!this.root || this.root.hidden) return "";
    if (this.files.length < this.config.min) return this.config.min === 1 ? "Додайте хоча б одне фото." : `Додайте щонайменше ${this.config.min} файли.`;
    return "";
  }
}

export class ContactForm {
  /** @param {HTMLElement} root element with [data-contact]; holds the form and any reason panels. */
  constructor(root) {
    this.root = root;
    this.form = root.querySelector("[data-cf-form]");
    this.fieldsets = [...this.form.querySelectorAll("[data-reason-fields]")];
    this.summaryBox = this.form.querySelector("[data-cf-summary]");
    this.success = root.querySelector("[data-cf-success]");
    this.reason = null;
    this.live = document.createElement("p");
    this.live.className = "sr-only";
    this.live.setAttribute("aria-live", "polite");
    this.form.append(this.live);
    this.attachments = new Attachments(this.form, (text) => this.announce(text));
    /** Variants may veto a submit (the wizard turns Enter on early steps into «Далі»). */
    this.beforeSubmit = null;
  }

  init() {
    this.form.noValidate = true;
    this.form.querySelectorAll("[data-max='today']").forEach((input) => (input.max = today()));
    this.form.addEventListener("change", (event) => {
      if (event.target.matches("[data-reason-input]")) this.setReason(event.target.value || null);
      else this.revalidate(event.target);
    });
    this.form.addEventListener("input", (event) => {
      if (event.target.matches("#cf-message")) this.updateCount();
      this.revalidate(event.target);
    });
    this.form.addEventListener("focusout", (event) => {
      const control = event.target;
      if (!control.matches("input, select, textarea") || control.type === "file") return;
      if (control.matches("[data-phone]")) control.value = this.formatPhone(control.value);
      if (control.value) this.check(this.controlFor(control));
    });
    this.form.addEventListener("submit", (event) => this.submit(event));
    this.success?.querySelector("[data-cf-again]")?.addEventListener("click", () => this.reset());
    this.summaryBox?.addEventListener("click", (event) => {
      const link = event.target.closest("a[href^='#']");
      if (!link) return;
      event.preventDefault();
      document.getElementById(link.hash.slice(1))?.focus();
    });
    const preset = new URLSearchParams(location.search).get("reason");
    const checked = this.form.querySelector("[data-reason-input]:checked, select[data-reason-input], input[type='hidden'][data-reason-input]");
    this.defaultReason = checked?.value || null;
    this.setReason(this.fieldsets.some((set) => set.dataset.reasonFields === preset) ? preset : this.defaultReason, { initial: true });
    this.updateCount();
  }

  announce(text) {
    this.live.textContent = "";
    requestAnimationFrame(() => (this.live.textContent = text));
  }

  reasonData(id = this.reason) {
    const set = this.fieldsets.find((fieldset) => fieldset.dataset.reasonFields === id);
    return set ? { id, label: set.dataset.label, hint: set.dataset.hint, fieldset: set } : null;
  }

  setReason(id, { initial = false } = {}) {
    if (id === this.reason && !initial) return;
    this.reason = id;
    const current = this.reasonData();
    this.fieldsets.forEach((fieldset) => {
      const active = fieldset === current?.fieldset;
      fieldset.hidden = !active;
      fieldset.disabled = !active;
    });
    this.form.querySelectorAll("[data-reason-input]").forEach((input) => {
      if (input.type === "radio") input.checked = input.value === id;
      else input.value = id || "";
    });
    this.root.querySelectorAll("[data-reason-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.reasonPanel !== (id || "none");
    });
    this.root.querySelectorAll("[data-reason-hint]").forEach((element) => (element.textContent = current?.hint || ""));
    this.root.querySelectorAll("[data-reason-label]").forEach((element) => (element.textContent = current?.label || ""));
    this.configureMessage(current?.fieldset);
    this.configureEmail(current?.fieldset);
    this.attachments.configure(current?.fieldset);
    this.clearErrors();
    if (!initial) {
      const url = new URL(location.href);
      if (id) url.searchParams.set("reason", id);
      else url.searchParams.delete("reason");
      history.replaceState(null, "", url);
      if (current) this.announce(`Тема: ${current.label}. Форму оновлено.`);
    }
    this.root.dispatchEvent(new CustomEvent("cf:reason", { detail: current && { ...current, initial } }));
  }

  configureMessage(fieldset) {
    const message = this.form.querySelector("#cf-message");
    if (!message) return;
    const optional = fieldset?.hasAttribute("data-message-optional");
    this.form.querySelector("[data-cf-message-label]").textContent = fieldset?.dataset.messageLabel || "Повідомлення";
    this.form.querySelector("[data-cf-message-req]").hidden = optional;
    message.placeholder = fieldset?.dataset.messagePlaceholder || "";
    message.required = !optional;
  }

  configureEmail(fieldset) {
    const email = this.form.querySelector("#cf-email");
    if (!email) return;
    const required = fieldset?.hasAttribute("data-require-email");
    email.required = required;
    this.form.querySelector("[data-cf-email-req]").hidden = !required;
    this.form.querySelector("[data-cf-email-optional]").hidden = required;
    this.form.querySelector("[data-cf-email-hint]").textContent = required ? "Надішлемо комерційну пропозицію." : "Надішлемо копію звернення.";
  }

  updateCount() {
    const message = this.form.querySelector("#cf-message");
    const count = this.form.querySelector("[data-cf-count]");
    if (message && count) count.textContent = `${message.value.length} / ${message.maxLength}`;
  }

  formatPhone(value) {
    let digits = value.replace(/\D/g, "");
    if (digits.length === 10 && digits.startsWith("0")) digits = `38${digits}`;
    const match = digits.match(/^380(\d{2})(\d{3})(\d{2})(\d{2})$/);
    return match ? `+380 ${match[1]} ${match[2]} ${match[3]} ${match[4]}` : value.trim();
  }

  /** A radio/checkbox belongs to its group fieldset; other controls stand alone. */
  controlFor(element) {
    return element.matches("[type='radio'], [type='checkbox']") && element.name !== "consent" ? element.closest("[data-cf-group]") || element : element;
  }

  active(element) {
    return !element.matches(":disabled") && !element.closest("[hidden]");
  }

  controls(scope) {
    const selector = "[data-cf-group][data-required], input:not([type='radio']):not([type='checkbox']):not([type='file']):not([name='website']), select, textarea, input[name='consent']";
    return [...scope.querySelectorAll(selector)].filter((element) => this.active(element));
  }

  /** Error message for one control, or "" when valid. */
  messageFor(control) {
    const value = (control.value || "").trim();
    const data = control.dataset;
    if (control.matches("[data-cf-group]")) return control.querySelector("input:checked") ? "" : data.errorRequired;
    if (control.type === "checkbox") return control.checked || !control.required ? "" : data.errorRequired;
    if (!value) return control.required ? data.errorRequired || "Заповніть це поле." : "";
    if (control.matches("[data-phone]") && !/^(380\d{9}|0\d{9})$/.test(value.replace(/\D/g, ""))) return data.errorPattern;
    if (control.type === "email" && !EMAIL.test(value)) return data.errorPattern;
    if (data.pattern && !new RegExp(data.pattern).test(value.replace(/\s/g, ""))) return data.errorPattern;
    if (control.max && control.type === "date" && value > control.max) return data.errorMax;
    if (data.minlength && value.length < Number(data.minlength)) return data.errorMin;
    return "";
  }

  errorElement(control) {
    const id = (control.getAttribute("aria-describedby") || "").split(" ").find((part) => part.endsWith("-error"));
    return id ? document.getElementById(id) : null;
  }

  setError(control, message) {
    const error = this.errorElement(control);
    if (error) {
      error.textContent = message || "";
      error.hidden = !message;
    }
    control.toggleAttribute("aria-invalid", Boolean(message));
    if (message) control.setAttribute("aria-invalid", "true");
    (control.closest(".cf-field") || control).classList.toggle("has-error", Boolean(message));
  }

  check(control) {
    const message = this.messageFor(control);
    this.setError(control, message);
    return message;
  }

  /** Re-check a control that already shows an error, so the message disappears as soon as it is fixed. */
  revalidate(element) {
    if (!element.matches?.("input, select, textarea") || element.type === "file") return;
    const control = this.controlFor(element);
    if (control.getAttribute("aria-invalid") === "true") this.check(control);
  }

  clearErrors() {
    this.form.querySelectorAll("[aria-invalid]").forEach((control) => this.setError(control, ""));
    if (this.summaryBox) this.summaryBox.hidden = true;
  }

  /** Validates the active controls inside scope; returns [{control, label, message}]. */
  validate(scope = this.form) {
    const problems = [];
    this.controls(scope).forEach((control) => {
      const message = this.check(control);
      if (message) problems.push({ control, label: this.labelFor(control), message, target: control.matches("[data-cf-group]") ? control.querySelector("input") : control });
    });
    const attach = this.attachments;
    if (attach.root && scope.contains(attach.root)) {
      const message = attach.validate();
      if (message) problems.push({ control: attach.input, label: cleanLabel(attach.root.querySelector("[data-cf-attach-label]")), message, target: attach.input });
      if (message || !attach.error.textContent) attach.showError(message);
    }
    return problems;
  }

  labelFor(control) {
    if (control.matches("fieldset")) return cleanLabel(control.querySelector("legend"));
    if (control.name === "consent") return "Згода";
    return cleanLabel(control.labels?.[0]);
  }

  /** Shows the summary for a failed scope and moves focus to it (or to the only field). */
  report(problems) {
    if (!this.summaryBox) {
      problems[0]?.target.focus();
      return;
    }
    const list = this.summaryBox.querySelector("[data-cf-summary-list]");
    list.innerHTML = "";
    problems.forEach(({ label, message, target }) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      if (!target.id) target.id = `cf-target-${Math.random().toString(36).slice(2, 8)}`;
      link.href = `#${target.id}`;
      link.textContent = label ? `${label}: ${message}` : message;
      item.append(link);
      list.append(item);
    });
    this.summaryBox.hidden = false;
    this.summaryBox.focus();
  }

  /** Readable list of what will be sent: [{label, value}] in form order. */
  summary() {
    const rows = [];
    const current = this.reasonData();
    if (current) rows.push({ label: "Тема", value: current.label });
    const seen = new Set();
    [...this.form.elements].forEach((element) => {
      if (!element.name || seen.has(element.name) || ["reason", "website", "consent"].includes(element.name) || !this.active(element)) return;
      seen.add(element.name);
      let value = "";
      let label = cleanLabel(element.labels?.[0]);
      if (element.type === "radio" || element.type === "checkbox") {
        label = cleanLabel(element.closest("fieldset")?.querySelector("legend"));
        value = [...this.form.querySelectorAll(`[name='${element.name}']:checked`)].filter((input) => this.active(input)).map((input) => input.value).join(", ");
      } else if (element.type === "file") {
        label = cleanLabel(this.attachments.root.querySelector("[data-cf-attach-label]"));
        value = this.attachments.files.map(({ file }) => file.name).join(", ");
      } else if (element.tagName === "SELECT") {
        value = element.value ? element.selectedOptions[0].textContent : "";
      } else {
        value = element.value.trim();
      }
      if (value) rows.push({ label, value });
    });
    return rows;
  }

  renderSummary(list) {
    list.innerHTML = "";
    this.summary().forEach(({ label, value }) => {
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      list.append(term, detail);
    });
  }

  submit(event) {
    event.preventDefault();
    if (this.beforeSubmit && this.beforeSubmit() === false) return;
    if (this.form.querySelector("[name='website']")?.value) return;
    const problems = this.validate();
    if (problems.length) {
      this.report(problems);
      return;
    }
    const button = this.form.querySelector("[type='submit']");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    const original = button.innerHTML;
    button.textContent = "Надсилаємо…";
    // Demonstration only: the WordPress handler (babykangaroo-mail) replaces this timeout.
    setTimeout(() => {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      button.innerHTML = original;
      this.showSuccess();
    }, 700);
  }

  showSuccess() {
    if (!this.success) return;
    this.success.querySelector("[data-cf-ticket]").textContent = `BK-${String(Math.floor(1000 + Math.random() * 9000))}`;
    const channel = this.form.querySelector("[name='channel']:checked")?.value;
    this.success.querySelector("[data-cf-success-channel]").textContent = CHANNEL_TEXT[channel] || "дзвінком";
    this.renderSummary(this.success.querySelector("[data-cf-success-summary]"));
    this.form.hidden = true;
    this.success.hidden = false;
    this.success.querySelector("h2").focus();
    this.root.dispatchEvent(new CustomEvent("cf:success"));
  }

  reset() {
    this.form.reset();
    this.attachments.clear();
    this.success.hidden = true;
    this.form.hidden = false;
    this.setReason(this.defaultReason, { initial: true });
    history.replaceState(null, "", location.pathname);
    this.updateCount();
    this.root.dispatchEvent(new CustomEvent("cf:reset"));
    (this.form.querySelector("[data-reason-input]:not([type='hidden'])") || this.form.querySelector("input, select, textarea")).focus();
  }
}
