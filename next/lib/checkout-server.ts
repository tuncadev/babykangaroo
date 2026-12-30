import 'server-only';
import { CartError, storeFetch, storeRequest } from './cart-server';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import { deliveryLabel, type BankAccount, type CheckoutDetails, type OrderResult, type PaymentMethod } from './checkout-types';
import { plain } from './commerce-types';
import { bindOrderResult, orderCookieId } from './receipt-order-binding';

/** HttpOnly cookie with "<order id>.<order key>" of the visitor's latest order; the key is its secret. */
export const ORDER_COOKIE = 'bk_order';
export const orderCookieOptions = (secure: boolean) => ({ httpOnly: true, secure, sameSite: 'lax' as const, path: '/', maxAge: 604800 });

export async function paymentMethods(): Promise<PaymentMethod[]> {
  try {
    const response = await fetch(wordpressRestUrl('/babykangaroo/v1/payments/methods'), { headers: wordpressHeaders(), cache: 'no-store', signal: AbortSignal.timeout(10000) });
    return response.ok ? await response.json() : [];
  } catch { return []; }
}

/** The shop's bank accounts for /rekvizyty (WooCommerce «Прямий банківський переказ»); empty while bank transfer is off or WordPress is down. */
export async function bankAccounts(): Promise<BankAccount[]> {
  try {
    const response = await fetch(wordpressRestUrl('/babykangaroo/v1/payments/bank-details'), { headers: wordpressHeaders(), cache: 'no-store', signal: AbortSignal.timeout(10000) });
    return response.ok ? await response.json() : [];
  } catch { return []; }
}

/** Places the order from the visitor's cart (WooCommerce Store API) and returns the order and where to go next. */
export async function placeOrder(token: string, details: CheckoutDetails, paymentMethod: string, parts = 0) {
  const address = {
    first_name: details.firstName.trim(), last_name: details.lastName.trim(), company: '',
    address_1: details.delivery === 'courier' ? `${details.street.trim()}, ${details.building.trim()}` : details.branch.trim(),
    address_2: details.delivery === 'courier' && details.apartment.trim() ? `кв. ${details.apartment.trim()}` : '',
    city: details.city.trim(), state: '', postcode: '', country: 'UA', phone: details.phone.trim(),
  };
  const note = [`Доставка: ${deliveryLabel(details)}`, details.note.trim()].filter(Boolean).join('\n');
  const { data } = await storeFetch('/checkout', token, 'POST', {
    billing_address: { ...address, email: details.email.trim() }, shipping_address: address,
    customer_note: note, payment_method: paymentMethod,
    // Checked against the Nova Poshta directory by the babykangaroo-nova-poshta mu-plugin.
    payment_data: [
      { key: 'bk_np_delivery', value: details.delivery }, { key: 'bk_np_city', value: details.cityRef },
      { key: 'bk_np_branch', value: details.delivery === 'branch' ? details.branchRef : '' },
      // Number of installment payments, checked by the babykangaroo-payments mu-plugin.
      ...(parts ? [{ key: 'bk_parts', value: String(parts) }] : []),
    ],
  });
  const result = data.payment_result ?? {};
  if (result.payment_status !== 'success' && result.payment_status !== 'pending') {
    const message = (result.payment_details ?? []).find((detail: { key: string }) => detail.key === 'message')?.value;
    throw new CartError(402, plain(message || 'Не вдалося створити оплату. Спробуйте ще раз або оберіть інший спосіб оплати.'));
  }
  return { order: Number(data.order_id), key: String(data.order_key), redirect: String(result.redirect_url ?? '') };
}

/** Reads the order from the cookie value; sync asks the payment provider first, pay starts a new payment attempt. */
export async function orderAction(cookie: string | undefined, action: 'view' | 'sync' | 'pay', includeAnalyticsReceipt = false): Promise<OrderResult | null> {
  const match = /^(\d{1,12})\.(wc_order_[A-Za-z0-9]{6,40})$/.exec(cookie ?? '');
  const id = orderCookieId(cookie);
  if (!match || id === null) return null;
  const response = await fetch(wordpressRestUrl('/babykangaroo/v1/payments/order'), {
    method: 'POST', headers: wordpressHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ order: id, key: match[2], action, ...(action === 'sync' && includeAnalyticsReceipt === true ? { include_analytics_receipt: true } : {}) }), cache: 'no-store', signal: AbortSignal.timeout(25000),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 404) return null;
  if (!response.ok) throw new CartError(response.status, plain(data.message ?? 'Не вдалося перевірити замовлення.'));
  // Ignore unsolicited optional data, including responses to ordinary view/pay and denied consent.
  if (!(action === 'sync' && includeAnalyticsReceipt === true)) delete data.analyticsReceipt;
  return bindOrderResult(data, id);
}

/** Empties the cart once its order is paid, accepted or awaiting a bank transfer, so the order is not placed twice. */
export async function clearCart(token: string | undefined) {
  if (!token) return;
  try { await storeRequest('/items', token, 'DELETE'); } catch { /* the cart may already be gone */ }
}
