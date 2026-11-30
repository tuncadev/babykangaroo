import 'server-only';
import { wordpressHeaders, wordpressResponse, wordpressRestUrl } from './wordpress';
import type { Cart } from './commerce-types';
import { plain } from './commerce-types';
import { publicMedia } from './media';
export const CART_COOKIE = 'bk_cart_token';
export class CartError extends Error { constructor(public status: number, message: string, public code = '') { super(message); } }
export async function storeRequest(path: string, token?: string, method = 'GET', body?: unknown) {
  return storeFetch(`/cart${path}`, token, method, body);
}
/** Any WooCommerce Store API route (`/cart…`, `/checkout`) with the visitor's Cart Token. */
export async function storeFetch(route: string, token?: string, method = 'GET', body?: unknown) {
  const url = wordpressRestUrl(`/wc/store/v1${route}`);
  const response = await wordpressResponse(url, { method, headers: wordpressHeaders({ 'Content-Type': 'application/json', ...(token ? { 'Cart-Token': token } : {}) }), ...(body === undefined ? {} : { body: JSON.stringify(body) }), cache: 'no-store', signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new CartError(response.status, plain(data.message ?? 'Не вдалося оновити кошик.'), data.code ?? '');
  return { data, token: response.headers.get('Cart-Token') || token };
}
/** WordPress product permalink → storefront product page (variation query and WordPress host dropped). */
function productPath(permalink: unknown) {
  try { const slug = new URL(String(permalink)).pathname.match(/\/product\/([^/]+)\/?$/)?.[1]; return slug ? `/product/${slug}` : ''; } catch { return ''; }
}
// Only cart presentation data crosses the server boundary. Session tokens and addresses do not.
export function cartView(data: Record<string, any>): Cart {
  const totals = data.totals;
  const packaging = data.extensions?.['babykangaroo-packaging'];
  if (!totals || !Array.isArray(data.items)) throw new Error('Invalid cart response');
  return {
    items: data.items.map((item: Record<string, any>) => ({
      key: item.key, id: item.id, name: plain(item.name), quantity: item.quantity,
      image: publicMedia(item.images?.[0]?.thumbnail || item.images?.[0]?.src || ''),
      href: productPath(item.permalink),
      variation: (item.variation ?? []).map((attribute: { attribute: string; value: string }) => ({ attribute: plain(attribute.attribute), value: plain(attribute.value) })),
      details: (item.item_data ?? []).map((detail: { key?: string; name?: string; value: string; display?: string }) => ({ key: plain(detail.key ?? detail.name ?? ''), value: plain(detail.display || detail.value || '') })),
      minimum: item.quantity_limits?.minimum ?? 1, maximum: item.quantity_limits?.maximum ?? 9999,
      multiple: item.quantity_limits?.multiple_of ?? 1, editable: item.quantity_limits?.editable ?? true,
      unitPrice: item.prices.price,
      lineTotal: String(Number(item.totals.line_total) + Number(item.totals.line_total_tax)),
      currency: item.prices.currency_code, minorUnit: item.prices.currency_minor_unit,
    })),
    itemCount: data.items_count, total: totals.total_price, subtotal: totals.total_items,
    discount: totals.total_discount, shipping: data.has_calculated_shipping ? totals.total_shipping : null, tax: totals.total_tax,
    currency: totals.currency_code, minorUnit: totals.currency_minor_unit, needsShipping: data.needs_shipping,
    parcel: parcelView(packaging),
    packedBranchCheckout: packaging?.packedBranchCheckout === true,
    courierFee: Math.max(0, Number(data.extensions?.['babykangaroo-nova-poshta']?.courierFee) || 0),
  };
}
function parcelView(parcel: Record<string, unknown> | undefined): Cart['parcel'] {
  const weight = Number(parcel?.weight);
  if (!parcel || !(weight > 0)) return null;
  return {
    weight, place: Number(parcel.place) || weight, boxes: Number(parcel.boxes) || 1, locker: parcel.locker === true,
    complete: parcel.complete === true, branchCheckReady: !!parcel.branchRequirements,
  };
}
