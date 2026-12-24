const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../lib/linked-variant.ts'), 'utf8');
const exports_ = {};
new Function('exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText)(exports_);
const { linkedVariantChoice, retainsLinkedId, purchaseChoice, linkedVerificationState } = exports_;

const fixture = (attributes = { mechanism: 'lift' }) => ({
  id: 1643,
  attributes: [{ key: 'mechanism', options: [{ value: 'base', label: 'Base' }, { value: 'lift', label: 'Lift updated' }] }],
  variations: [{ id: 1649, attributes: { mechanism: 'base' }, price: 13028 },
    { id: 1651, attributes, price: 14137 }],
});

test('restores exact variant and live choice label, not the cheaper alternative', () => {
  const result = linkedVariantChoice(fixture(), 1643, 1651);
  assert.equal(result.variation.id, 1651);
  assert.equal(result.variation.price, 14137);
  assert.deepEqual(result.choices, { mechanism: 'lift' });
  assert.deepEqual(result.labels, ['Lift updated']);
});
test('rejects explicit value removed from parent domain', () => {
  const data = fixture();
  data.attributes[0].options.pop();
  assert.equal(linkedVariantChoice(data, 1643, 1651), null);
});
test('rejects explicit removed key, even when the other key matches', () => {
  assert.equal(linkedVariantChoice(fixture({ mechanism: 'lift', removed: 'blue' }), 1643, 1651), null);
});
test('preserves missing or empty wildcard without inventing its option', () => {
  for (const data of [fixture({}), fixture({ mechanism: '' })]) {
    const result = linkedVariantChoice(data, 1643, 1651);
    assert.equal(result.variation.id, 1651);
    assert.deepEqual(result.choices, {});
    assert.deepEqual(result.labels, []);
  }
});
test('rejects wrong parent, missing ID and duplicate exact ID', () => {
  assert.equal(linkedVariantChoice(fixture(), 999, 1651), null);
  assert.equal(linkedVariantChoice(fixture(), 1643, 999), null);
  const data = fixture();
  data.variations.push(data.variations[1]);
  assert.equal(linkedVariantChoice(data, 1643, 1651), null);
});

test('no-op and wildcard completion retain the exact higher-priced ID', () => {
  const data = fixture({ mechanism: '' });
  for (const selected of [{}, { mechanism: 'base' }, { mechanism: 'lift' }]) {
    assert.equal(retainsLinkedId(data, 1651, selected), true);
    assert.equal(purchaseChoice(data, selected, 1651).id, 1651);
    assert.equal(purchaseChoice(data, selected, 1651).price, 14137);
  }
  const explicit = fixture();
  assert.equal(retainsLinkedId(explicit, 1651, { mechanism: 'lift' }), true);
  assert.equal(purchaseChoice(explicit, { mechanism: 'lift' }, 1651).price, 14137);
  assert.equal(retainsLinkedId(explicit, 1651, { mechanism: 'base' }), false);
  assert.equal(purchaseChoice(explicit, { mechanism: 'base' }, 1651), undefined);
  assert.equal(purchaseChoice(explicit, { mechanism: 'base' }, null).id, 1649);
  assert.equal(purchaseChoice(explicit, {}, null), undefined);
});
test('missing pinned ID is never replaced by first matching option', () => {
  assert.equal(purchaseChoice(fixture(), { mechanism: 'base' }, 999), undefined);
});
test('failed live verification suppresses cached price, attributes and stock and distinguishes retry from absence', () => {
  const failed = linkedVerificationState(14137, 'instock', ['cached'], 'unverified');
  assert.deepEqual(failed, { price: null, stockStatus: null, attributes: [], notice: 'Не вдалося перевірити варіант' });
  const unavailable = linkedVerificationState(null, 'instock', ['cached']);
  assert.deepEqual(unavailable, { price: null, stockStatus: null, attributes: [], notice: 'Варіант недоступний' });
  const recovered = linkedVerificationState(14137, 'onbackorder', ['Live']);
  assert.deepEqual(recovered, { price: 14137, stockStatus: 'onbackorder', attributes: ['Live'], notice: null });
});


test('query selection strict and unique, no coercion or fallback', () => {
  assert.equal(exports_.requestedVariant([]), null);
  assert.equal(exports_.requestedVariant(['1651']), 1651);
  for (const values of [[''], ['01651'], ['1.651e3'], ['1651.0'], ['0x673'], ['1651 '], ['-1'], ['0'], ['12345678901'], ['1649','1651'], ['1651','1651']]) assert.equal(exports_.requestedVariant(values), 'invalid');
});
test('server exact published identity requires unique ID and finite price', () => {
  const row = { id: 1651, productId: 1643, price: 14137 };
  assert.equal(exports_.exactPublishedVariant([row],1643,1651),row);
  for (const rows of [[], [row,row], [{ ...row,productId: 99 }], [{ ...row,price: NaN }]]) assert.equal(exports_.exactPublishedVariant(rows,1643,1651), undefined);
});
test('unavailable stock is not invented and old API omission is unknown', () => {
  assert.equal(linkedVerificationState(14137, undefined).stockStatus,null);
  assert.equal(linkedVerificationState(14137, 'unknown').stockStatus,null);
  assert.equal(linkedVerificationState(14137, 'outofstock').stockStatus,'outofstock');
  assert.equal(linkedVerificationState(14137, 'instock').stockStatus,'instock');
});

test('direct variant path accepts no query or same exact canonical ID only', () => {
  assert.equal(exports_.matchingVariantPath('1649',[]),true);
  assert.equal(exports_.matchingVariantPath('1649',['1649']),true);
  for (const values of [['1651'], ['1649','1649'], ['1649','1651'], ['01649'], ['1649.0'], [''], ['1649 ']]) assert.equal(exports_.matchingVariantPath('1649',values),false);
  for (const path of ['01649','1649.0','0','-1649','%31%36%34%39']) assert.equal(exports_.matchingVariantPath(path,[]),false);
});
