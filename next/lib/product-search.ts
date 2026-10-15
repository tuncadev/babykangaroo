import type { Product } from './homepage-types';

// One matcher for the header suggestions and the catalog page, so "show all" lists the same products.
const normalize = (value: string) => value.toLocaleLowerCase('uk').replace(/[’'ʼ`"«»]/g, '').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

export function searchTerms(query: string) { return normalize(query).split(' ').filter(Boolean); }

function haystack(product: Product) {
  return normalize([product.name, product.categoryLabel, ...product.attributes.flatMap((attribute) => attribute.values)].join(' '));
}

export function matchesQuery(product: Product, terms: string[]) {
  if (!terms.length) return true;
  const text = haystack(product);
  return terms.every((term) => text.includes(term));
}

// Name matches first (whole query at the start, then anywhere), then category/attribute matches.
function rank(product: Product, phrase: string) {
  const name = normalize(product.name);
  return name.startsWith(phrase) ? 0 : name.includes(phrase) ? 1 : 2;
}

export function searchProducts(products: Product[], query: string) {
  const terms = searchTerms(query);
  const phrase = terms.join(' ');
  return products.filter((product) => matchesQuery(product, terms)).map((product, index) => ({ product, index, rank: rank(product, phrase) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index).map((item) => item.product);
}
