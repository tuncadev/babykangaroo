import { emailTemplates, emailOrder } from "../data/emails.js";

const frame = document.querySelector("[data-email-frame]");
const choices = [...document.querySelectorAll("[data-email-choice]")];
const show = () => {
  const email = emailTemplates.find((item) => `#${item.id}` === location.hash) || emailTemplates[0];
  const url = `/emails/${email.id}.html`;
  frame.src = url;
  frame.title = `Лист: ${email.label}`;
  document.querySelector("[data-email-subject]").textContent = email.subject.replace("{order_number}", emailOrder.number);
  document.querySelector("[data-email-preheader]").textContent = email.preheader;
  document.querySelector("[data-email-open]").href = url;
  for (const choice of choices) {
    if (choice.dataset.emailChoice === email.id) choice.setAttribute("aria-current", "true");
    else choice.removeAttribute("aria-current");
  }
};

// The same-origin iframe has no email scripts. Size to content so every footer stays visible.
const resize = () => {
  const body = frame.contentDocument?.body;
  if (body) frame.style.height = `${Math.ceil(body.getBoundingClientRect().height) + 2}px`;
};
frame.addEventListener("load", resize);
new ResizeObserver(resize).observe(frame);
window.addEventListener("hashchange", show);
for (const button of document.querySelectorAll("[data-preview-width]")) {
  button.addEventListener("click", () => {
    document.querySelector("[data-email-stage]").classList.toggle("is-mobile", button.dataset.previewWidth === "mobile");
    for (const sibling of document.querySelectorAll("[data-preview-width]")) {
      sibling.setAttribute("aria-pressed", String(sibling === button));
    }
  });
}
show();
