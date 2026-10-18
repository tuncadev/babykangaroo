// Entry for the five contact examples (contact-1…5.html): shared form plus each example's own flow.
import "@fontsource-variable/manrope";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/oswald/cyrillic-400.css";
import "../styles/base/global.css";
import "../styles/components/header.css";
import "../styles/components/dialogs.css";
import "../styles/components/footer.css";
import "../styles/components/menu-variants.css";
import "../styles/components/contact-form.css";
import "../styles/components/contact-variants.css";
import { initStore } from "./components/store.js";
import { initDialogs, initMobileNav, refreshIcons } from "./components/ui.js";
import { ContactForm } from "./components/contact-form.js";
import { ContactWizard, ContactChat, ContactTabs, ContactHelpFirst } from "./components/contact-variants.js";

initStore();
initDialogs();
initMobileNav();
const root = document.querySelector("[data-contact]");
if (root) {
  const form = new ContactForm(root);
  if (root.matches("[data-cv2]")) new ContactWizard(form).init();
  if (root.matches("[data-cv3]")) new ContactChat(form).init();
  if (root.matches("[data-cv4]")) new ContactTabs(form).init();
  if (root.matches("[data-cv5]")) new ContactHelpFirst(form).init();
  form.init();
}
refreshIcons();
