import type { ProductSummary } from './homepage-types';
import { SEARCH_SYNONYMS } from './search-dictionary';

// One matcher for the header suggestions and the catalog page, so "show all" lists the same products.
// Visitors may type Ukrainian, Russian, English or Cyrillic spellings of Latin model names.

const normalize = (value: string) => value.toLocaleLowerCase('uk').replace(/[’'ʼ`"«»№()]/g, '').replace(/[-–—_/×]/g, ' ').replace(/\s+/g, ' ').trim();
// Letters that differ between Ukrainian and Russian spellings of the same word.
const fold = (value: string) => value.replace(/[іїы]/g, 'и').replace(/[єэё]/g, 'е').replace(/ґ/g, 'г');
const prepare = (value: string) => fold(normalize(value));

const LATIN: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', ґ: 'g', д: 'd', е: 'e', є: 'ye', ё: 'e', ж: 'zh', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const transliterate = (value: string) => [...value].map((letter) => LATIN[letter] ?? letter).join('');

const synonyms = Object.entries(SEARCH_SYNONYMS).map(([key, values]) => [prepare(key), values.map(prepare)] as const);

// Each typed word becomes a set of alternatives; a product matches when every word matches one of them.
type Term = string[];

function alternatives(word: string): Term {
  const folded = fold(word);
  const result = new Set([folded]);
  // Tolerate a different ending ("elite" → "elit", "ліжка" → "ліжк").
  if (folded.length >= 5) result.add(folded.slice(0, -1));
  // A dictionary word applies when typed in full or partly, as suggestions update while typing ("крова" → "кровать").
  for (const [key, values] of synonyms) if (folded.startsWith(key) || (folded.length >= 3 && key.startsWith(folded))) values.forEach((value) => result.add(value));
  if (/[а-яіїєґё]/.test(word)) {
    const latin = transliterate(word);
    result.add(latin);
    if (latin.length >= 5) result.add(latin.slice(0, -1));
  }
  return [...result];
}

export function searchTerms(query: string): Term[] {
  return normalize(query).split(' ').filter(Boolean).map(alternatives);
}

function haystack(product: ProductSummary) {
  return prepare([product.name, product.categoryLabel, ...product.attributes.flatMap((attribute) => attribute.values)].join(' '));
}

export function matchesQuery(product: ProductSummary, terms: Term[]) {
  if (!terms.length) return true;
  const text = haystack(product);
  const compact = text.replace(/ /g, '');
  return terms.every((term) => term.some((alternative) => text.includes(alternative) || compact.includes(alternative)));
}

// Name matches first (the typed words at the start, then anywhere), then category/attribute matches.
function rank(product: ProductSummary, phrase: string) {
  const name = prepare(product.name);
  return name.startsWith(phrase) ? 0 : name.includes(phrase) ? 1 : 2;
}

export function searchProducts<T extends ProductSummary>(products: T[], query: string): T[] {
  const terms = searchTerms(query);
  const phrase = prepare(query);
  return products.filter((product) => matchesQuery(product, terms)).map((product, index) => ({ product, index, rank: rank(product, phrase) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index).map((item) => item.product);
}
