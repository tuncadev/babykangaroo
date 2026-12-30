// Native Node TypeScript synthetic fixtures only. No application entry point or third-party tags.
import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGa4Receipt, readAnalyticsReceipt } from '../lib/analytics-receipt.ts';

const base = () => ({
  version: 1, currency: 'UAH', merchandiseMinor: 10000, shippingMinor: 0,
  taxMinor: 0, feeMinor: 0,
  items: [{ itemId: '101', quantity: 1, netLineMinor: 10000 }],
});
const expected = (total: unknown = 10000, currency: unknown = 'UAH') => ({ total, currency });
const mixed = () => ({
  version: 1, currency: 'UAH', merchandiseMinor: 13334, shippingMinor: 2000, taxMinor: 765, feeMinor: 275,
  items: [
    { itemId: '202', quantity: 3, netLineMinor: 10001 },
    { itemId: '202', quantity: 1, netLineMinor: 3333 },
  ],
});
const cents = (items: NonNullable<ReturnType<typeof buildGa4Receipt>>['items']) =>
  items.reduce((sum, row) => sum + Math.round(row.price * 100) * row.quantity, 0);

test('valid minimal receipt: only known fields and independent copy', () => {
  const raw = base();
  const read = readAnalyticsReceipt(raw, expected());
  assert.deepEqual(read, raw);
  assert.notEqual(read, raw);
  assert.notEqual(read?.items, raw.items);
  assert.notEqual(read?.items[0], raw.items[0]);
  assert.deepEqual(buildGa4Receipt(raw, expected()), {
    currency: 'UAH', value: 100, shipping: 0, tax: 0,
    items: [{ item_id: '101', quantity: 1, price: 100 }],
  });
});

test('post-discount quantity allocation exactly conserves line cents, duplicate IDs and quantity', () => {
  const result = buildGa4Receipt(mixed(), expected(16374));
  assert.deepEqual(result, { currency: 'UAH', value: 133.34, shipping: 20, tax: 7.65, items: [
    { item_id: '202', quantity: 1, price: 33.33 },
    { item_id: '202', quantity: 2, price: 33.34 },
    { item_id: '202', quantity: 1, price: 33.33 },
  ]});
  assert.equal(cents(result!.items), 13334);
  assert.equal(result!.items.reduce((sum, item) => sum + item.quantity, 0), 4);
});

test('shipping, tax and signed fee reconcile gross but do not inflate merchandise', () => {
  const raw = { ...base(), feeMinor: -100, shippingMinor: 200, taxMinor: 70 };
  assert.deepEqual(buildGa4Receipt(raw, expected(10170)), {
    currency: 'UAH', value: 100, shipping: 2, tax: 0.7,
    items: [{ item_id: '101', quantity: 1, price: 100 }],
  });
});

test('fully discounted zero and sub-unit remainder retain all ordered units', () => {
  const free = { ...base(), merchandiseMinor: 0, items: [{ itemId: '1', quantity: 3, netLineMinor: 0 }] };
  assert.deepEqual(buildGa4Receipt(free, expected(0))?.items, [{ item_id: '1', quantity: 3, price: 0 }]);
  const tiny = { ...base(), merchandiseMinor: 1, items: [{ itemId: '1', quantity: 3, netLineMinor: 1 }] };
  assert.deepEqual(buildGa4Receipt(tiny, expected(1))?.items, [
    { item_id: '1', quantity: 2, price: 0 }, { item_id: '1', quantity: 1, price: 0.01 },
  ]);
});

test('large valid opaque identifier preserved without numeric precision loss', () => {
  const raw = { ...base(), items: [{ ...base().items[0], itemId: '9223372036854775807' }] };
  assert.equal(buildGa4Receipt(raw, expected())?.items[0]?.item_id, '9223372036854775807');
});
test('cent/quantity bounds preserve exact arithmetic at maximums', () => {
  const raw = { ...base(), merchandiseMinor: 999_999_999_999,
    items: [{ itemId: '9', quantity: 9999, netLineMinor: 999_999_999_999 }] };
  const result = buildGa4Receipt(raw, expected(raw.merchandiseMinor));
  assert.ok(result);
  assert.equal(cents(result.items), raw.merchandiseMinor);
  assert.equal(result.items.reduce((sum, row) => sum + row.quantity, 0), 9999);
});
test('200 projected rows accepted, 201+ rejected completely; no partial result', () => {
  const many = (count: number, quantity: number) => ({
    ...base(), merchandiseMinor: count,
    items: Array.from({ length: count }, (_, index) => ({ itemId: String(index + 1), quantity, netLineMinor: 1 })),
  });
  assert.equal(buildGa4Receipt(many(200, 1), expected(200))?.items.length, 200);
  assert.equal(buildGa4Receipt(many(100, 2), expected(100))?.items.length, 200);
  assert.equal(buildGa4Receipt(many(101, 2), expected(101)), null);
  assert.equal(readAnalyticsReceipt(many(201, 1), expected(201)), null);
});

const malformed: [string, unknown, { total: unknown; currency: unknown }?][] = [
  ['missing payload', undefined], ['null payload', null], ['array payload', []],
  ['legacy unversioned payload', { ...base(), version: undefined }],
  ['future version', { ...base(), version: 2 }],
  ['foreign payload currency', { ...base(), currency: 'USD' }],
  ['foreign expected currency', base(), expected(10000, 'USD')],
  ['expected gross omitted', base(), { total: undefined, currency: 'UAH' }],
  ['expected gross string', base(), expected('10000')],
  ['negative expected gross', base(), expected(-10000)],
  ['non-finite expected gross', base(), expected(Infinity)],
  ['gross mismatch', base(), expected(10001)],
  ['extra arbitrary top-level field', { ...base(), privateField: 'fixture' }],
  ['extra arbitrary line field', { ...base(), items: [{ ...base().items[0], arbitraryName: 'fixture' }] }],
  ['empty item list', { ...base(), items: [] }],
  ['sparse non-JSON item list', { ...base(), items: new Array(1) }],
  ['non-list items', { ...base(), items: {} }],
  ['unsupported inherited data', Object.create(base())],
  ['invalid amount type', { ...base(), merchandiseMinor: '10000' }],
  ['NaN amount', { ...base(), merchandiseMinor: NaN }],
  ['fractional amount', { ...base(), merchandiseMinor: 10000.1 }],
  ['negative merchandise', { ...base(), merchandiseMinor: -10000 }],
  ['negative zero', { ...base(), shippingMinor: -0 }],
  ['negative shipping', { ...base(), shippingMinor: -1 }],
  ['invalid tax', { ...base(), taxMinor: -1 }],
  ['signed fee exceeds bound', { ...base(), feeMinor: -1_000_000_000_000 }],
  ['unsafe integer', { ...base(), merchandiseMinor: Number.MAX_SAFE_INTEGER + 1 }],
  ['line total mismatch', { ...base(), items: [{ ...base().items[0], netLineMinor: 9999 }] }],
  ['aggregate line overflow', { ...base(), merchandiseMinor: 999_999_999_999,
    items: [{ itemId: '1', quantity: 1, netLineMinor: 999_999_999_999 }, { itemId: '2', quantity: 1, netLineMinor: 1 }] }],
  ['line missing field', { ...base(), items: [{ itemId: '101', quantity: 1 }] }],
  ['numeric item ID', { ...base(), items: [{ ...base().items[0], itemId: 101 }] }],
  ['malformed item ID', { ...base(), items: [{ ...base().items[0], itemId: '1e2' }] }],
  ['noncanonical item ID', { ...base(), items: [{ ...base().items[0], itemId: '001' }] }],
  ['zero ID', { ...base(), items: [{ ...base().items[0], itemId: '0' }] }],
  ['ID above signed int64', { ...base(), items: [{ ...base().items[0], itemId: '9223372036854775808' }] }],
  ['fractional quantity', { ...base(), items: [{ ...base().items[0], quantity: 1.5 }] }],
  ['zero quantity', { ...base(), items: [{ ...base().items[0], quantity: 0 }] }],
  ['quantity above bound', { ...base(), items: [{ ...base().items[0], quantity: 10000 }] }],
  ['quantity string', { ...base(), items: [{ ...base().items[0], quantity: '1' }] }],
  ['negative line amount', { ...base(), items: [{ ...base().items[0], netLineMinor: -1 }] }],
];
for (const [label, raw, order] of malformed) {
  test('fail closed: ' + label, () => {
    assert.equal(readAnalyticsReceipt(raw, order ?? expected()), null);
    assert.equal(buildGa4Receipt(raw, order ?? expected()), null);
  });
}
