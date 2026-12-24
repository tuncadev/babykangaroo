const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
function load(file, requireStub = () => { throw Error('Unexpected import'); }) {
  const compiled = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', compiled)(exports, requireStub);
  return exports;
}
const media = load('lib/variant-images.ts');
const { variantImages, variantMediaComplete, variantGalleryUpdate } = media;
test('only the exact row media survives; duplicates removed', () => {
  assert.deepEqual(variantImages({ image: '/amber.png', gallery: ['/amber-detail.png', '/amber.png'] }),
    ['/amber.png', '/amber-detail.png']);
});
test('legacy or missing ownership does not fall back to parent or extras', () => {
  assert.deepEqual(variantImages({ image: '/parent-mixed.png' }), []);
  assert.deepEqual(variantImages({ image: '', gallery: ['/amber-detail.png'] }), []);
  assert.equal(variantMediaComplete([{ image: '/blue.png', gallery: [] }, { image: '', gallery: [] }]), false);
});
const product = { id: 1643, slug: 'fixture', name: 'Fixture', variable: true, price: 13028,
  image: '/blue.png', gallery: ['/blue-detail.png', '/amber.png'], description: 'Fixture', categoryLabel: 'Fixture' };
const variant = (id, sku, color, image, gallery) => ({ id, productId: 1643, sku, price: id===1649 ? 13028 : 14137,
  stockStatus: 'instock', image, gallery, attributes: [{ name: 'Колір', value: color }] });
async function feed(variants) {
  const { GET } = load('app/feeds/google.xml/route.ts', (name) => ({
    '@/lib/catalog-export': { publishedCatalog: async () => ({ products: [product], variants: new Map([[1643, variants]]) }) },
    '@/lib/product-url': { productUrl: () => '/product/fixture' },
    '@/lib/site': { absoluteUrl: (p) => 'https://example.invalid' + p, site: { currency: 'UAH', brand: 'Fixture', name: 'Fixture', tagline: 'Fixture' } },
    '@/lib/seo': { snippet: (x) => x },
    '@/lib/variant-images': media,
  })[name] ?? (() => { throw Error('Unexpected import: ' + name); })());
  return GET();
}
test('feed keeps stable offer ids and each color has only proven media', async () => {
  const result = await feed([variant(1649,'SKU-B','Blue','/blue.png',['/blue-detail.png']),
    variant(1651,'SKU-A','Amber','/amber.png',['/amber-detail.png'])]);
  assert.equal(result.status, 200);
  const items = (await result.text()).match(/<item>.*?<\/item>/g);
  assert.equal(items.length, 2);
  assert.match(items[0], /<g:id>SKU-B<\/g:id>/);
  assert.match(items[1], /<g:id>SKU-A<\/g:id>/);
  assert.match(items[1], /amber-detail\.png/);
  assert.doesNotMatch(items[1], /blue/);
});
test('one missing verified main fails entire feed, never a partial replacement', async () => {
  const result = await feed([variant(1649,'SKU-B','Blue','/blue.png',[]), variant(1651,'SKU-A','Amber','',[])]);
  assert.equal(result.status, 503);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  assert.doesNotMatch(await result.text(), /SKU-B|SKU-A/);
});

test('missing/error clears exact cached media even before options data exists', () => {
  assert.equal(variantGalleryUpdate(undefined, { engaged: false, exact: true, failed: false }), null);
  assert.deepEqual(variantGalleryUpdate(undefined, { engaged: false, exact: true, failed: true }), []);
  assert.deepEqual(variantGalleryUpdate({ image: '', gallery: ['/stale.png'] }, { engaged: false, exact: true, failed: false }), []);
  assert.deepEqual(variantGalleryUpdate({ image: '/amber.png', gallery: ['/amber-extra.png'] }, { engaged: false, exact: true, failed: false }), ['/amber.png', '/amber-extra.png']);
});
test('generic parent media is allowed only before any selection; incomplete choice clears previous row', () => {
  assert.equal(variantGalleryUpdate(undefined, { engaged: false, exact: false, failed: false }), null);
  assert.deepEqual(variantGalleryUpdate(undefined, { engaged: true, exact: false, failed: false }), []);
  assert.deepEqual(variantGalleryUpdate(undefined, { engaged: true, exact: false, failed: true }), []);
  assert.deepEqual(variantGalleryUpdate({ image: '/blue.png', gallery: [] }, { engaged: true, exact: false, failed: false }), ['/blue.png']);
});
