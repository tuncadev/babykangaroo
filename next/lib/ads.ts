'use client';
// Browser side of the ad and analytics tags (components/analytics/AdTags.tsx loads them after consent).
// Events go to the GTM dataLayer in GA4 ecommerce form and to the Meta Pixel; each one is sent only while the
// visitor allows the matching cookie category, so nothing queues up for a tag that may load later.
import { parseConsent, CONSENT_COOKIE, type ConsentChoices } from '@/lib/consent';
import type { Cart, CartItem } from '@/lib/commerce-types';

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };
declare global { interface Window { dataLayer?: unknown[]; fbq?: Fbq; _fbq?: Fbq } }

export type AdItem = { item_id: string; item_name: string; price: number; quantity: number; item_variant?: string };
type CheckoutSnapshot = { items: AdItem[]; value: number; currency: string; user: Record<string, string> };

const CHECKOUT = 'bk-ad-checkout';
const SENT = 'bk-ad-purchases';

function consent(): ConsentChoices | null {
  if (typeof document === 'undefined') return null;
  return parseConsent(document.cookie.split('; ').find((item) => item.startsWith(`${CONSENT_COOKIE}=`))?.slice(CONSENT_COOKIE.length + 1));
}
const googleAllowed = (choices = consent()) => !!choices && (choices.analytics || choices.marketing);
const metaAllowed = (choices = consent()) => !!choices?.marketing;

/** gtag-style command into the dataLayer (consent mode needs the arguments object, not a plain array). */
export function gtag(..._args: unknown[]) {
  window.dataLayer = window.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

function google(event: string, ecommerce: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  if (!googleAllowed()) return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({ event, ecommerce, ...extra });
}
// Pixel calls made before AdTags has loaded and initialised the Pixel (a full page load fires events first).
let pendingMeta: (() => void)[] = [];
function whenPixel(call: () => void) { if (window.fbq) call(); else pendingMeta.push(call); }
/** Called by AdTags right after fbq('init'). */
export function flushMeta() { const calls = pendingMeta; pendingMeta = []; calls.forEach((call) => call()); }
function meta(event: string, data: Record<string, unknown>, eventId?: string) {
  if (!metaAllowed()) return;
  whenPixel(() => window.fbq!('track', event, data, eventId ? { eventID: eventId } : undefined));
}

const money = (value: string, minor: number) => Number(value) / 10 ** minor;
export function cartItem(item: CartItem, quantity = item.quantity): AdItem {
  const variant = item.variation.map((part) => part.value).join(' / ');
  return { item_id: String(item.id), item_name: item.name, price: money(item.unitPrice, item.minorUnit), quantity, ...(variant ? { item_variant: variant } : {}) };
}
const total = (items: AdItem[]) => Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
const metaContents = (items: AdItem[]) => ({ content_ids: items.map((item) => item.item_id), content_type: 'product', contents: items.map((item) => ({ id: item.item_id, quantity: item.quantity })), num_items: items.reduce((sum, item) => sum + item.quantity, 0) });

/** Product page. The id is the parent product, the feed's item_group_id, hence Meta's product_group. */
export function adViewItem(product: { id: number; name: string; price: number | null; category: string }, currency: string) {
  const value = product.price ?? 0;
  google('view_item', { currency, value, items: [{ item_id: String(product.id), item_name: product.name, item_category: product.category, price: value, quantity: 1 }] });
  meta('ViewContent', { content_ids: [String(product.id)], content_type: 'product_group', content_name: product.name, content_category: product.category, value, currency });
}

/** Lines whose quantity grew between two cart states (the add-to-cart answer is the whole new cart). */
export function adAddToCart(before: Cart | null, after: Cart) {
  const previous = new Map(before?.items.map((item) => [item.key, item.quantity]) ?? []);
  const items = after.items.filter((item) => item.quantity > (previous.get(item.key) ?? 0)).map((item) => cartItem(item, item.quantity - (previous.get(item.key) ?? 0)));
  if (!items.length) return;
  const value = total(items);
  google('add_to_cart', { currency: after.currency, value, items });
  meta('AddToCart', { ...metaContents(items), value, currency: after.currency });
}

export function adBeginCheckout(cart: Cart) {
  const items = cart.items.map((item) => cartItem(item));
  const value = money(cart.total, cart.minorUnit);
  google('begin_checkout', { currency: cart.currency, value, items });
  meta('InitiateCheckout', { ...metaContents(items), value, currency: cart.currency });
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
/** Normalised and hashed as Google (enhanced conversions) and Meta (Conversions API) expect; never stored in plain text. */
async function hashedUser(details: { email: string; phone: string; firstName: string; lastName: string }) {
  const phone = details.phone.replace(/\D/g, '');
  const fields: Record<string, string> = { em: details.email.trim().toLowerCase(), ph: phone.length === 10 && phone.startsWith('0') ? `38${phone}` : phone,
    fn: details.firstName.trim().toLowerCase(), ln: details.lastName.trim().toLowerCase(), country: 'ua' };
  const user: Record<string, string> = {};
  try { for (const [key, value] of Object.entries(fields)) if (value) user[key] = await sha256(value); } catch { /* no SubtleCrypto: send without user data */ }
  return user;
}

/** Payment step submitted: report the payment choice and keep the cart for the purchase event on the result page. */
export async function adAddPaymentInfo(cart: Cart, method: string, details: Parameters<typeof hashedUser>[0]) {
  const items = cart.items.map((item) => cartItem(item));
  const value = money(cart.total, cart.minorUnit);
  google('add_payment_info', { currency: cart.currency, value, payment_type: method, items });
  meta('AddPaymentInfo', { ...metaContents(items), value, currency: cart.currency });
  if (!googleAllowed() && !metaAllowed()) return;
  const snapshot: CheckoutSnapshot = { items, value, currency: cart.currency, user: await hashedUser(details) };
  try { sessionStorage.setItem(CHECKOUT, JSON.stringify(snapshot)); } catch { /* the purchase is still sent without items */ }
}

function cookie(name: string) { return document.cookie.split('; ').find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''; }

/**
 * Order placed (paid, accepted or awaiting a bank transfer): once per order in this browser. The same event ID goes to
 * the Meta Pixel and to the Conversions API (/api/conversion), so Meta counts the purchase once.
 */
export function adPurchase(order: { number: string; total: number; currency: string }) {
  const choices = consent();
  if (!googleAllowed(choices) && !metaAllowed(choices)) return;
  let sent: string[] = [];
  try { sent = JSON.parse(localStorage.getItem(SENT) || '[]'); } catch { /* storage unavailable: send once per page view */ }
  if (sent.includes(order.number)) return;
  let snapshot: CheckoutSnapshot | null = null;
  try { snapshot = JSON.parse(sessionStorage.getItem(CHECKOUT) || 'null'); sessionStorage.removeItem(CHECKOUT); } catch { /* sent without items */ }
  const value = order.total / 100, items = snapshot?.items ?? [], eventId = `purchase-${order.number}`;
  const user = snapshot?.user ?? {};
  google('purchase', { transaction_id: order.number, currency: order.currency, value, items },
    user.em || user.ph ? { user_data: { ...(user.em ? { sha256_email_address: user.em } : {}), ...(user.ph ? { sha256_phone_number: user.ph } : {}) } } : {});
  if (metaAllowed(choices)) {
    meta('Purchase', { ...metaContents(items), value, currency: order.currency }, eventId);
    // Server copy once the Pixel has had a moment to set _fbp/_fbc, which help Meta match the visitor.
    const url = location.href;
    whenPixel(() => setTimeout(() => {
      if (!metaAllowed()) return;
      void fetch('/api/conversion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ eventId, user, fbp: cookie('_fbp'), fbc: cookie('_fbc'), url }) }).catch(() => {});
    }, 1500));
  }
  try { localStorage.setItem(SENT, JSON.stringify([...sent, order.number].slice(-20))); } catch { /* best effort */ }
}
