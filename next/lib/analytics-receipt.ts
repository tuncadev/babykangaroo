/** Optional saved-order analytics projection. No event dispatch, checkout state or customer data. */
export type ReceiptLine = {
  itemId: string;
  quantity: number;
  netLineMinor: number;
};
export type AnalyticsReceipt = {
  version: 1;
  currency: 'UAH';
  merchandiseMinor: number;
  shippingMinor: number;
  taxMinor: number;
  feeMinor: number;
  items: ReceiptLine[];
};
export type Ga4Receipt = {
  currency: 'UAH';
  value: number;
  shipping: number;
  tax: number;
  items: { item_id: string; quantity: number; price: number }[];
};

const MAX_MINOR = 999_999_999_999;
const MAX_LINES = 200;
const MAX_QUANTITY = 9999;
const MAX_INT64 = '9223372036854775807';

const receiptKeys = ['version', 'currency', 'merchandiseMinor', 'shippingMinor', 'taxMinor', 'feeMinor', 'items'];
const lineKeys = ['itemId', 'quantity', 'netLineMinor'];

/** Exact JSON object shape. Unknown data is not silently accepted as part of v1. */
function exactObject(raw: unknown, keys: readonly string[]): raw is Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const prototype = Object.getPrototypeOf(raw);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const own = Object.keys(raw);
  return own.length === keys.length && keys.every(key => Object.hasOwn(raw, key));
}
function minor(raw: unknown, signed = false): raw is number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && !Object.is(raw, -0) &&
    Math.abs(raw) <= MAX_MINOR && (signed || raw >= 0);
}
function itemId(raw: unknown): raw is string {
  // Woo product/variation IDs are opaque decimal strings. Never coerce to JS Number.
  return typeof raw === 'string' && /^[1-9][0-9]{0,18}$/.test(raw) &&
    (raw.length < 19 || raw <= MAX_INT64);
}
function quantity(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 1 && raw <= MAX_QUANTITY;
}

/**
 * Validate against the independently supplied gross order total (integer kopecks) and currency.
 * Copy only allow-listed fields. No stale browser data, coercion, rounding, payment or consent decisions.
 */
export function readAnalyticsReceipt(raw: unknown, expected: { total: unknown; currency: unknown }): AnalyticsReceipt | null {
  if (expected.currency !== 'UAH' || !minor(expected.total) || !exactObject(raw, receiptKeys)) return null;
  const { version, currency, merchandiseMinor, shippingMinor, taxMinor, feeMinor, items } = raw;
  if (version !== 1 || currency !== 'UAH' || !minor(merchandiseMinor) ||
    !minor(shippingMinor) || !minor(taxMinor) || !minor(feeMinor, true) ||
    !Array.isArray(items) || !items.length || items.length > MAX_LINES) return null;
  const copied: ReceiptLine[] = [];
  let sum = 0;
  for (const line of items) {
    if (!exactObject(line, lineKeys) || !itemId(line.itemId) ||
      !quantity(line.quantity) || !minor(line.netLineMinor)) return null;
    sum += line.netLineMinor;
    if (sum > MAX_MINOR) return null;
    copied.push({ itemId: line.itemId, quantity: line.quantity, netLineMinor: line.netLineMinor });
  }
  if (sum !== merchandiseMinor || merchandiseMinor + shippingMinor + taxMinor + feeMinor !== expected.total) return null;
  return { version: 1, currency: 'UAH', merchandiseMinor, shippingMinor, taxMinor, feeMinor, items: copied };
}

/**
 * Allocate each discounted line exactly in integer kopecks before converting to GA4 major units.
 * If the net line does not divide evenly, use at most two rows with the same item ID and
 * quantities that conserve every original unit. Never truncate or guess if the 200-row
 * event cap would be exceeded. An unavailable/invalid projection stays unavailable.
 * Fees reconcile gross but are not GA4 merchandise, shipping or tax.
 */
export function buildGa4Receipt(raw: unknown, expected: { total: unknown; currency: unknown }): Ga4Receipt | null {
  const receipt = readAnalyticsReceipt(raw, expected);
  if (!receipt) return null;
  const items: Ga4Receipt['items'] = [];
  for (const line of receipt.items) {
    const unitMinor = Math.floor(line.netLineMinor / line.quantity);
    const highQty = line.netLineMinor % line.quantity;
    const lowQty = line.quantity - highQty;
    if (items.length + (highQty ? 2 : 1) > MAX_LINES) return null;
    items.push({ item_id: line.itemId, quantity: lowQty, price: unitMinor / 100 });
    if (highQty) items.push({ item_id: line.itemId, quantity: highQty, price: (unitMinor + 1) / 100 });
  }
  return {
    currency: 'UAH', value: receipt.merchandiseMinor / 100,
    shipping: receipt.shippingMinor / 100, tax: receipt.taxMinor / 100, items,
  };
}
