const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.join(__dirname, '..');
const mock = {
  'next/link': { default: ({ children, prefetch, ...props }) => React.createElement('a', props, children) },
  '@/components/storefront/ProductCard': { default: ({ product }) => React.createElement('a', { href: '/product/' + product.slug }, product.name) },
  '@/components/storefront/Select': { default: () => null },
  '@/components/storefront/Icon': { default: () => null },
  '@/components/catalog/CatalogRoute': {
    default: () => null,
    catalogFacts: async (category) => ({ count: category?.count ?? 61, label: category?.name }),
    catalogCategory: async (slug) => slug === 'beds' ? cat : undefined,
  },
  'next/navigation': { notFound() { throw Error('Not found'); } },
  '@/lib/share-cards': { categoryShareImage: () => undefined },
  './site': { site: { name: 'Fixture', locale: 'uk_UA' } },
  './CatalogFilters': { default: () => null },
  '@/lib/tracking': { markSearchPick() { throw Error('Fixture cannot track'); } },
};
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name);
  const compiled = ts.transpileModule(fs.readFileSync(path.join(root, name), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  cache.set(name, exports);
  new Function('exports', 'require', compiled)(exports, (id) =>
    mock[id] ?? (id.startsWith('@/lib/') ? load(id.slice(2) + '.ts') : id.startsWith('.') ? load(path.join(path.dirname(name), id + '.ts')) : require(id)));
  return exports;
}

const { catalogPageItems, catalogPagination } = load('lib/catalog-pagination.ts');
const { categoryProducts } = load('lib/catalog-facets.ts');
const { default: CatalogPage } = load('components/catalog/CatalogPage.tsx');
const cat = { id: 1, slug: 'beds', count: 51, name: 'Ліжка', url: '/catalog/beds', children: [] };
const other = { id: 2, slug: 'chairs', count: 10, name: 'Крісла', url: '/catalog/chairs', children: [] };
const categories = [cat, other];
const products = Array.from({ length: 61 }, (_, i) => ({
  id: i + 1, name: `Модель ${i + 1}`, slug: `fixture-${i + 1}`, price: 1000 + i,
  categoryIds: [i < 51 ? 1 : 2], categorySlugs: [i < 51 ? 'beds' : 'chairs'], attributes: [],
}));
const links = (html) => [...html.matchAll(/href="(\/product\/fixture-\d+)"/g)].map((match) => match[1]);
function render(query, category) {
  const basePath = category?.url ?? '/catalog';
  const paging = catalogPagination(query, basePath, categoryProducts(products, categories, category).length);
  return { paging, html: renderToStaticMarkup(React.createElement(CatalogPage, {
    products, categories, category, initialPage: paging.page, basePath,
  })) };
}

test('SSR page links reach distinct slices and page two is self-canonical', () => {
  const first = render({});
  const second = render({ page: '2', utm_source: 'fixture' });
  assert.deepEqual(first.paging, { page: 1, path: '/catalog', noindex: false });
  assert.deepEqual(second.paging, { page: 2, path: '/catalog?page=2', noindex: false });
  assert.match(first.html, /href="\/catalog\?page=2"/);
  assert.match(second.html, /href="\/catalog"/);
  assert.match(second.html, /href="\/catalog\?page=3"/);
  assert.equal(links(first.html).length, 24);
  assert.equal(links(second.html).length, 24);
  assert.equal(links(second.html)[0], '/product/fixture-25');
  assert.equal(links(first.html).filter((link) => links(second.html).includes(link)).length, 0);
  assert.equal(links(render({ page: '3' }).html).length, 13);
});

test('category pagination groups exactly the same products in SSR and collection slices', () => {
  const { paging, html } = render({ page: '3' }, cat);
  assert.deepEqual(paging, { page: 3, path: '/catalog/beds?page=3', noindex: false });
  assert.deepEqual(links(html), catalogPageItems(categoryProducts(products, categories, cat), 3).map(({ slug }) => '/product/' + slug));
  assert.equal(links(html).length, 3);
  assert.match(html, /href="\/catalog\/beds\?page=2"/);
  assert.doesNotMatch(html, /href="\/catalog\/beds\?page=4"/);
});

test('filters, search, and sort have clean canonical and noindex even with a page', () => {
  for (const key of ['category', 'collection', 'size', 'color', 'option', 'price', 'q', 'sort']) {
    assert.deepEqual(catalogPagination({ [key]: 'fixture', page: '2' }, '/catalog', 61), { page: 1, path: '/catalog', noindex: true });
  }
});

test('invalid, repeated, unsafe, and out-of-range page values do not create indexable duplicates', () => {
  for (const page of ['0', '-1', '02', '1.5', '1e2', 'Infinity', '9007199254740992', ['2', '2'], '4', '']) {
    assert.deepEqual(catalogPagination({ page }, '/catalog', 61), { page: 1, path: '/catalog', noindex: true });
  }
  assert.deepEqual(catalogPagination({ page: '1' }, '/catalog', 61), { page: 1, path: '/catalog', noindex: false });
  assert.deepEqual(catalogPagination({ page: '2' }, '/catalog/chairs', 10), { page: 1, path: '/catalog/chairs', noindex: true });
});


test('actual route metadata preserves page canonicals and marks filtered duplicates noindex', async () => {
  const catalog = load('app/catalog/page.tsx');
  const category = load('app/catalog/[slug]/page.tsx');
  const page2 = await catalog.generateMetadata({ searchParams: Promise.resolve({ page: '2' }) });
  assert.equal(page2.alternates.canonical, '/catalog?page=2');
  assert.equal(page2.openGraph.url, '/catalog?page=2');
  assert.equal(page2.robots, undefined); // inherit the site's global policy
  const filtered = await catalog.generateMetadata({ searchParams: Promise.resolve({ page: '2', sort: 'price-desc' }) });
  assert.equal(filtered.alternates.canonical, '/catalog');
  assert.equal(filtered.robots.index, false);
  const params = Promise.resolve({ slug: 'beds' });
  assert.equal((await category.generateMetadata({ params, searchParams: Promise.resolve({ page: '3' }) })).alternates.canonical, '/catalog/beds?page=3');
  const outOfRange = await category.generateMetadata({ params, searchParams: Promise.resolve({ page: '4' }) });
  assert.equal(outOfRange.alternates.canonical, '/catalog/beds');
  assert.equal(outOfRange.robots.index, false);
});
