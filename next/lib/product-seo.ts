import { money, type Product } from './homepage-types';
import { snippet } from './seo';

/**
 * Search titles and descriptions of product pages (SEO audit 2026-10-22, wording approved by the owner).
 * Supplier names keep their quotation marks on the page («Пуф "MAXI"»); search results get the name without them,
 * the price, and a description that tells members of one series apart. Only the product's own data is used.
 */

const TITLE_MAX = 65;
const DESCRIPTION_MAX = 160;
const BRAND = 'BabyKangaroo';
const DELIVERY = 'Безкоштовна доставка у відділення Нової пошти.';

/** Category names (plural) → one item, for names that are only a model code («SPACE-0507» → «Ліжко-машинка SPACE-0507»). */
const SINGULAR: Record<string, string> = {
  'Ліжка-машинки': 'Ліжко-машинка', 'Ліжка-кімнати': 'Ліжко-кімната', 'Дитячі ліжка': 'Дитяче ліжко', 'Двоспальні ліжка': 'Двоспальне ліжко',
  'Ліжка': 'Ліжко', 'Крісла': 'Крісло', 'Пуфи': 'Пуф', 'Матраци': 'Матрац', 'Наматрацники': 'Наматрацник', 'Простирадла': 'Простирадло',
  'Комоди': 'Комод', 'Шафи': 'Шафа', 'Шафи-купе': 'Шафа-купе', 'Стелажі': 'Стелаж', 'Пенали': 'Пенал', 'Настінні полиці': 'Настінна полиця',
  'Приліжкові тумби': 'Приліжкова тумба', 'Письмові столи': 'Письмовий стіл', 'Кутові столи': 'Кутовий стіл', 'Столи': 'Стіл',
};

/** The product name without supplier quotation marks, with the furniture type in front when the name is only a model code. */
export function productSeoName(product: Pick<Product, 'name' | 'categoryLabel'>): string {
  const clean = product.name.replace(/["“”„«»]/g, '').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s+/g, ' ').trim();
  if (/\p{Script=Cyrillic}/u.test(clean)) return clean;
  const type = product.categoryLabel.split('·').map((part) => part.trim()).reverse().map((part) => SINGULAR[part]).find(Boolean);
  return type ? `${type} ${clean}` : clean;
}

/** «Name — ціна від 9 966 ₴ | BabyKangaroo»; the price is left out when the title would pass 65 characters. */
export function productTitle(product: Product): string {
  const name = productSeoName(product);
  const plain = `${name} | ${BRAND}`;
  if (product.price === null) return plain;
  const range = product.variable && product.priceMax !== null && product.priceMax > product.price;
  const priced = `${name} — ${range ? 'ціна від ' : ''}${money(product.price)} | ${BRAND}`;
  return priced.length <= TITLE_MAX ? priced : plain;
}

const words = (text: string) => text.split(' ').filter(Boolean);
const token = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}+-]/gu, '');
/** Words after the first that name the model: Latin, digits or a capital («Bueno», «E-1», «№5», «Драйв»). */
const isModel = (word: string) => { const plain = word.replace(/[^\p{L}\p{N}+-]/gu, ''); return /[A-Za-z0-9]/.test(plain) || /^\p{Lu}/u.test(plain); };

/** The first sentence with the product name in it, so descriptions of one series differ («Двоспальне ліжко Bueno з велюровою…»). */
function withName(sentence: string, name: string): string {
  const nameWords = words(name);
  const sentenceWords = words(sentence);
  const present = new Set(sentenceWords.flatMap((word) => { const plain = token(word); return [plain, ...plain.split('-')]; }));
  if (nameWords.slice(1).filter(isModel).every((word) => present.has(token(word)))) return sentence;
  let shared = 0;
  while (shared < nameWords.length && shared < sentenceWords.length && token(nameWords[shared]) === token(sentenceWords[shared])) shared++;
  const next = sentenceWords[shared] ?? '';
  if (shared > 0 && nameWords.slice(shared).every(isModel) && /^\p{Ll}/u.test(next)) return [...nameWords, ...sentenceWords.slice(shared)].join(' ');
  const lowered = /^\p{Lu}\p{Ll}/u.test(sentence) ? sentence[0].toLowerCase() + sentence.slice(1) : sentence;
  return `${name} — ${lowered}`;
}

/** Ukrainian count form: 1 колір, 2–4 кольори, 5+ кольорів. */
function plural(count: number, [one, few, many]: [string, string, string]): string {
  const tens = count % 100, units = count % 10;
  if (tens >= 11 && tens <= 14) return many;
  return units === 1 ? one : units >= 2 && units <= 4 ? few : many;
}

/** «4 кольори тканини на вибір» from the first colour attribute with a choice. */
function colourFact(product: Product): string {
  const attribute = product.attributes.find((item) => /^колір/i.test(item.name) && item.values.length > 1);
  if (!attribute) return '';
  const count = attribute.values.length;
  const detail = attribute.name.replace(/^колір/i, '').trim().toLowerCase();
  return `${count} ${plural(count, ['колір', 'кольори', 'кольорів'])}${detail ? ` ${detail}` : ''} на вибір.`;
}

const DIMENSION = /(\d{3,4})\s*[х×xX*]\s*(\d{3,4})/;

/** Sleeping area from the text («Спальне місце 1800 × 800 мм»), otherwise from the size attribute when every value parses. */
function sizeFact(product: Product, base: string): string {
  const stated = base.match(/Спальне місце[\s—–-]*([\d\s×,]+(?:або\s+[\d\s×]+)?мм)/);
  if (stated) return `Спальне місце ${stated[1].replace(/\s+/g, ' ').trim()}.`;
  const attribute = product.attributes.find((item) => /^розмір/i.test(item.name) && item.values.length > 0);
  if (!attribute) return '';
  const sizes = attribute.values.map((value) => value.match(DIMENSION));
  if (sizes.some((size) => !size)) return '';
  if (sizes.length > 3) return `${sizes.length} ${plural(sizes.length, ['розмір', 'розміри', 'розмірів'])} на вибір.`;
  const list = sizes.map((size) => `${size![1]} × ${size![2]}`);
  const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} або ${list.at(-1)}` : list[0];
  return `${/спальн/i.test(attribute.name) ? 'Спальне місце' : 'Розмір'} ${joined} мм.`;
}

const covers = (text: string, fact: string) =>
  fact.startsWith('Спальне місце') || fact.startsWith('Розмір ') ? DIMENSION.test(text) : fact.startsWith('Матрац') ? /матрац\S* у комплекті/i.test(text) : text.includes(fact);

/**
 * The product's own text (excerpt, else description) with its name in the first sentence, then the facts that set it
 * apart: colour choice, sleeping area, mattress included, and free branch delivery when it fits. Never over 160 characters.
 */
export function productDescription(product: Product): string {
  const name = productSeoName(product);
  const base = (product.excerpt || product.description || `${name} — дитячі меблі ${product.categoryLabel ? `(${product.categoryLabel}) ` : ''}Viorina Deko.`).replace(/\s+/g, ' ').trim();
  const [first, ...rest] = base.split(/(?<=[.!?])\s+/);
  const lead = withName(/[.!?…]$/.test(first) ? first : `${first}.`, name);
  const facts = [colourFact(product), sizeFact(product, base), /матрац\S* у комплекті/i.test(base) ? 'Матрац у комплекті.' : ''].filter(Boolean);
  const compose = (sentences: string[], delivery: boolean) => {
    const text = [lead, ...sentences].join(' ');
    return [text, ...facts.filter((fact) => !covers(text, fact)), ...(delivery ? [DELIVERY] : [])].join(' ');
  };
  for (let count = rest.length; count >= 0; count--) {
    for (const delivery of [true, false]) {
      const text = compose(rest.slice(0, count), delivery);
      if (text.length <= DESCRIPTION_MAX) return text;
    }
  }
  // The whole text is too long: keep the first sentence (shortened only when it alone is too long) and the facts that fit, in order.
  let text = lead.length <= DESCRIPTION_MAX ? lead : snippet(lead, DESCRIPTION_MAX);
  for (const fact of facts) if (!covers(lead, fact) && text.length + 1 + fact.length <= DESCRIPTION_MAX) text = `${text} ${fact}`;
  return text;
}
