// One-off/manual import of the local, owner-supplied reference text. No runtime EJS dependency.
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../html/src');
const pages = {};
for (const slug of ['about', 'contacts', 'faq', 'delivery-and-returns', 'payment-info']) {
  const source = fs.readFileSync(path.join(root, `${slug}.html`), 'utf8');
  const marker = "include('components/info-page.ejs', ";
  const start = source.indexOf(marker) + marker.length;
  const end = source.indexOf(') %>', start);
  // These are JavaScript object literals in our trusted local EJS reference, never remote input.
  pages[slug] = new Function(`return (${source.slice(start, end)});`)();
}
// Replace reference-only commerce claims with the current storefront behavior.
pages.about.sections[0].paragraphs = ['BabyKangaroo — магазин дитячих меблів Viorina Deko. Тут можна порівняти моделі, обрати параметри та зібрати власну композицію кімнати.'];
pages.contacts.sections[2].paragraphs = ['BabyKangaroo — магазин меблів Viorina Deko. Дані продавця та контактна інформація наведені на сторінці «Продавець та контакти».'];
pages.faq.sections[0].paragraphs = ['На сайті відображаються ціни каталогу магазину. Для товарів із варіантами оберіть параметри, щоб побачити точну ціну. Підсумок кошика залежить від вибраної комплектації та кількості.'];
pages['payment-info'].intro = 'Інформація про оплату замовлень. Оформлення та онлайн-оплата на сайті наразі недоступні.';
pages['payment-info'].sections = [
  { title: 'Оплата замовлення', paragraphs: ['Способи та умови оплати наведені в документі «Оплата та доставка». До запуску оформлення зверніться до продавця для уточнення умов.'] },
  { title: 'Онлайн-оплата', paragraphs: ['Онлайн-оплата на сайті наразі недоступна.'] },
  { title: 'Безпека', paragraphs: pages['payment-info'].sections[3].paragraphs },
];
fs.writeFileSync(new URL('../lib/content/info.json', import.meta.url), JSON.stringify(pages, null, 2) + '\n');
const documents = {};
const names = { 'public-offer': '01-public-offer.md', 'payment-delivery': '02-payment-delivery.md', 'returns-exchanges': '03-returns-exchanges.md', warranty: '04-warranty.md', 'privacy-policy': '05-privacy-policy.md', 'cookies-policy': '06-cookies-policy.md', 'seller-contacts': '07-seller-contacts.md' };
const clean = (text) => text.replace(/\*\*/g, '').trim();
for (const [slug, filename] of Object.entries(names)) {
  const lines = fs.readFileSync(path.resolve(root, '../../docs/legal', filename), 'utf8').split(/\r?\n/);
  const document = { title: clean(lines.find((line) => line.startsWith('# ')).slice(2)), metadata: [], sections: [] };
  let section;
  let paragraph = [];
  let list = [];
  function flush() {
    if (!section) return;
    if (paragraph.length) section.blocks.push({ type: 'paragraph', text: clean(paragraph.join('\n')) });
    if (list.length) section.blocks.push({ type: 'list', items: list.map(clean) });
    paragraph = []; list = [];
  }
  for (const line of lines.slice(1)) {
    if (line.startsWith('## ')) { flush(); section = { id: `legal-section-${document.sections.length + 1}`, title: clean(line.slice(3)), blocks: [] }; document.sections.push(section); }
    else if (!section) { const match = line.match(/^\*\*(.+?):\*\*\s*(.*)$/); if (match) document.metadata.push({ label: match[1], value: clean(match[2]) }); }
    else if (line.startsWith('### ')) { flush(); section.blocks.push({ type: 'subheading', text: clean(line.slice(4)) }); }
    else if (line.startsWith('- ')) { if (paragraph.length) flush(); list.push(line.slice(2)); }
    else if (!line.trim()) flush();
    else { if (list.length) flush(); paragraph.push(line); }
  }
  flush(); documents[slug] = document;
}
fs.writeFileSync(new URL('../lib/content/legal.json', import.meta.url), JSON.stringify(documents, null, 2) + '\n');
