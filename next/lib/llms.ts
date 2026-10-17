import 'server-only';
import { flatCategories, money, type Category, type Product } from './homepage-types';
import type { Variant } from './variants';
import { productUrl } from './product-url';
import { absoluteUrl, site } from './site';
import info from './content/info.json';
import { legalDocuments, legalPath, legalText, legalTokens } from './legal';
import { displayPhone, workingHours, type Business } from './business';

/** Markdown for AI assistants (llmstxt.org): /llms.txt is the short guide, /llms-full.txt adds the whole catalogue. */
function pages(business: Business | null) {
  const tokens = business ? legalTokens(business) : null;
  return [
    ...Object.entries(info).map(([slug, page]) => ({ slug, title: page.title, note: page.intro })),
    ...legalDocuments.map((doc) => ({ slug: legalPath(doc.slug).slice(1), title: doc.title, note: tokens ? legalText(doc.lead, tokens) : '' })),
  ];
}

function priceText(product: Product): string {
  if (product.price === null) return 'ціну уточнюйте';
  return product.variable && product.priceMax !== null && product.priceMax !== product.price
    ? `від ${money(product.price)} до ${money(product.priceMax)}` : money(product.price);
}

export function llmsSummary(categories: Category[], business: Business | null): string {
  const all = flatCategories(categories);
  const top = all.filter((category) => !all.some((other) => other.id === category.parent));
  const lines = [
    `# ${site.name}`, '',
    `> ${site.name} — український інтернет-магазин дитячих меблів фабрики ${site.brand}: ліжка та ліжка-машинки, ліжка-кімнати, письмові столи, крісла й пуфи, шафи, комоди, матраци й текстиль для сну. Ціни в гривнях, доставка «Новою поштою» по Україні.`, '',
    `- Сайт: ${absoluteUrl('/')}`,
    ...(business ? [`- Телефон: ${displayPhone(business.phone)}`, `- E-mail: ${business.email}`, `- Години відповідей: ${workingHours(business.hours, true)}`] : []),
    `- Повний каталог з цінами для AI-асистентів: ${absoluteUrl('/llms-full.txt')}`, '',
    '## Каталог', '', `- [Усі товари](${absoluteUrl('/catalog')})`,
    ...top.flatMap((category) => [
      `- [${category.name}](${absoluteUrl(category.url)}): ${category.count} товарів${category.description ? ` — ${category.description}` : ''}`,
      ...all.filter((child) => child.parent === category.id).map((child) => `  - [${child.name}](${absoluteUrl(child.url)}): ${child.count}`),
    ]), '',
    '## Покупцям', '',
    ...pages(business).map((page) => `- [${page.title}](${absoluteUrl(`/${page.slug}`)})${page.note ? `: ${page.note}` : ''}`), '',
  ];
  return lines.join('\n');
}

export function llmsCatalog(products: Product[], variants: Map<number, Variant[]>, categories: Category[], business: Business | null): string {
  const sections = products.map((product) => {
    const options = variants.get(product.id) ?? [];
    return [
      `### [${product.name}](${absoluteUrl(productUrl(product))})`, '',
      `- Категорія: ${product.categoryLabel || '—'}`, `- Виробник: ${site.brand}`, `- Ціна: ${priceText(product)}`,
      `- Наявність: ${product.stockStatus === 'outofstock' ? 'знято з виробництва' : 'доступний до замовлення'}`,
      ...product.attributes.filter((attribute) => attribute.values.length).map((attribute) => `- ${attribute.name}: ${attribute.values.join(', ')}`),
      ...(options.length ? ['- Варіанти:', ...options.map((variant) => `  - ${variant.attributes.map((attribute) => `${attribute.name}: ${attribute.value}`).join('; ')} — ${money(variant.price)}`)] : []),
      ...(product.description ? ['', product.description.replace(/\s+/g, ' ').trim()] : []), '',
    ].join('\n');
  });
  return [llmsSummary(categories, business), '## Товари', '', ...sections].join('\n');
}
