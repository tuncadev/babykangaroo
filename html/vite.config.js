import { defineConfig } from "vite";
import ejs from "ejs";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  products,
  categories,
  money,
  priceBuckets,
  colorFamilies,
} from "./src/assets/data/catalog.js";

import { heroSlides } from "./src/assets/data/hero.js";
import { account } from "./src/assets/data/account.js";
import { menuCategories, menuVariants, products as productCount } from "./src/assets/data/menu.js";
import { logoExamples } from "./src/assets/data/logos.js";
import { contactReasons, contactChannels, contactVariants, shopContacts } from "./src/assets/data/contact.js";
import { landings, selectProducts, landingFact, landingHref } from "./src/assets/data/landings.js";
import { campaignProducts } from "./src/assets/data/campaign-catalog.js";
import { campaignFamilies } from "./src/assets/data/campaign-families.js";
import { emailTemplatesPlugin, emailPreviewData } from "./email-templates.js";

const root = fileURLToPath(new URL("./src", import.meta.url));

const legalRoot = fileURLToPath(new URL("../docs/legal/", import.meta.url));
function cleanMarkdown(value) {
  return value.replace(/\*\*/g, "").trim();
}
function parseLegalDocument(filename) {
  const lines = fs.readFileSync(`${legalRoot}${filename}`, "utf8").split(/\r?\n/);
  const title = cleanMarkdown(lines.find((line) => line.startsWith("# "))?.slice(2) || "Юридична інформація");
  const metadata = lines
    .slice(1, lines.findIndex((line) => line.startsWith("## ")))
    .filter((line) => line.startsWith("**"))
    .map((line) => {
      const match = line.match(/^\*\*(.+?):\*\*\s*(.*)$/);
      return match ? { label: match[1], value: match[2] } : null;
    })
    .filter(Boolean);
  const sections = [];
  let section = null;
  let paragraph = [];
  let list = [];
  const flush = () => {
    if (!section) return;
    if (paragraph.length) {
      section.blocks.push({ type: "paragraph", text: cleanMarkdown(paragraph.join(" ")) });
      paragraph = [];
    }
    if (list.length) {
      section.blocks.push({ type: "list", items: list.map(cleanMarkdown) });
      list = [];
    }
  };
  lines.forEach((line) => {
    if (line.startsWith("## ")) {
      flush();
      section = { id: `legal-section-${sections.length + 1}`, number: String(sections.length + 1), title: cleanMarkdown(line.slice(3)), blocks: [] };
      sections.push(section);
    } else if (line.startsWith("### ")) {
      flush();
      section?.blocks.push({ type: "subheading", text: cleanMarkdown(line.slice(4)) });
    } else if (line.startsWith("- ")) {
      if (paragraph.length) flush();
      list.push(line.slice(2));
    } else if (!line.trim()) {
      flush();
    } else if (!line.startsWith("# ") && !line.startsWith("**")) {
      paragraph.push(line);
    }
  });
  flush();
  return { title, shortTitle: title, metadata, sections, source: filename };
}
const legalDocuments = {
  publicOffer: parseLegalDocument("01-public-offer.md"),
  paymentDelivery: parseLegalDocument("02-payment-delivery.md"),
  returnsExchanges: parseLegalDocument("03-returns-exchanges.md"),
  warranty: parseLegalDocument("04-warranty.md"),
  privacyPolicy: parseLegalDocument("05-privacy-policy.md"),
  cookiesPolicy: parseLegalDocument("06-cookies-policy.md"),
  sellerContacts: parseLegalDocument("07-seller-contacts.md"),
};
export default defineConfig({
  root,
  publicDir: "../public",
  plugins: [
    emailTemplatesPlugin(),
    {
      name: "babykangaroo-ejs",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          return ejs.render(
            html,
            { products, categories, heroSlides, money, priceBuckets, colorFamilies, legalDocuments, account, menuCategories, menuVariants, productCount, logoExamples, contactReasons, contactChannels, contactVariants, shopContacts, landings, selectProducts, landingFact, landingHref, campaignProducts, campaignFamilies, ...emailPreviewData },
            { filename: `${root}/index.html` },
          );
        },
      },
    },
  ],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        emails: `${root}/emails.html`,
        home: `${root}/index.html`,
        product: `${root}/product.html`,
        deliveryAndReturns: `${root}/delivery-and-returns.html`,
        paymentInfo: `${root}/payment-info.html`,
        contacts: `${root}/contacts.html`,
        about: `${root}/about.html`,
        faq: `${root}/faq.html`,
        publicOffer: `${root}/public-offer.html`,
        paymentDelivery: `${root}/payment-delivery.html`,
        returnsExchanges: `${root}/returns-exchanges.html`,
        warranty: `${root}/warranty.html`,
        privacyPolicy: `${root}/privacy-policy.html`,
        cookiesPolicy: `${root}/cookies-policy.html`,
        sellerContacts: `${root}/seller-contacts.html`,
        productTemplates: `${root}/product-section-templates-responsive.html`,
        catalog1: `${root}/catalog-1.html`,
        catalog2: `${root}/catalog-2.html`,
        catalog3: `${root}/catalog-3.html`,
        cart: `${root}/cart.html`,
        delivery: `${root}/delivery.html`,
        payment: `${root}/payment.html`,
        bankTransfer: `${root}/bank-transfer.html`,
        paymentSuccess: `${root}/payment-success.html`,
        paymentFailed: `${root}/payment-failed.html`,
        thankYou: `${root}/thank-you.html`,
        ctaTemplates: `${root}/cta-templates.html`,
        menu1: `${root}/menu-1.html`,
        menu2: `${root}/menu-2.html`,
        menu3: `${root}/menu-3.html`,
        menu4: `${root}/menu-4.html`,
        menu5: `${root}/menu-5.html`,
        logoExamples: `${root}/logo-examples.html`,
        contact1: `${root}/contact-1.html`,
        contact2: `${root}/contact-2.html`,
        contact3: `${root}/contact-3.html`,
        contact4: `${root}/contact-4.html`,
        contact5: `${root}/contact-5.html`,
        landings: `${root}/landings.html`,
        campaigns: `${root}/campaigns.html`,
        campaignCollection: `${root}/campaign-collection.html`,
        campaignProduct: `${root}/campaign-product.html`,
        campaignRoom: `${root}/campaign-room.html`,
        landing1: `${root}/landing-1.html`,
        landing2: `${root}/landing-2.html`,
        landing3: `${root}/landing-3.html`,
        landing4: `${root}/landing-4.html`,
        landing5: `${root}/landing-5.html`,
        landing6: `${root}/landing-6.html`,
        landing7: `${root}/landing-7.html`,
        landing8: `${root}/landing-8.html`,
        landing9: `${root}/landing-9.html`,
        landing10: `${root}/landing-10.html`,
        notFound: `${root}/404.html`,
        accountLogin: `${root}/account-login.html`,
        account: `${root}/account.html`,
        accountOrders: `${root}/account-orders.html`,
        accountOrder: `${root}/account-order.html`,
        accountWishlist: `${root}/account-wishlist.html`,
        accountAddresses: `${root}/account-addresses.html`,
        accountProfile: `${root}/account-profile.html`,
      },
    },
  },
});
