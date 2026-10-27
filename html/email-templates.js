import ejs from "ejs";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { emailTemplates, emailOrder, emailShop, emailMoney } from "./src/assets/data/emails.js";

export const emailPreviewData = { emailTemplates, emailOrder, emailShop, emailMoney };
const filename = fileURLToPath(new URL("./src/components/emails/document.ejs", import.meta.url));

// Render full documents directly: email HTML must retain inline styles and Outlook comments,
// without the storefront CSS, JavaScript, hashed asset dependencies or Vite's HTML transform.
export function emailTemplatesPlugin() {
  const render = (email) => ejs.render(fs.readFileSync(filename, "utf8"), { ...emailPreviewData, email }, { filename });
  return {
    name: "babykangaroo-email-references",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = new URL(request.url, "http://localhost").pathname;
        const email = emailTemplates.find((item) => pathname === `/emails/${item.id}.html`);
        if (!email) return next();
        try {
          response.setHeader("Content-Type", "text/html; charset=utf-8");
          response.end(render(email));
        } catch (error) { next(error); }
      });
    },
    generateBundle() {
      for (const email of emailTemplates) {
        this.emitFile({ type: "asset", fileName: `emails/${email.id}.html`, source: render(email) });
      }
    },
  };
}
