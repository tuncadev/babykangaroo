'use client';
// Browser side of the ad and analytics tags (components/analytics/AdTags.tsx loads them after consent).
// Events go to the GTM dataLayer in GA4 ecommerce form and to the Meta Pixel; each one is sent only while the
// visitor allows the matching cookie category, so nothing queues up for a tag that may load later.
import { parseConsent, CONSENT_COOKIE, type ConsentChoices } from '@/lib/consent';
import { makePurchaseAttempts } from './receipt-attempts';
import { readIdentity } from './analytics-identity';
import type { Cart, CartItem } from '@/lib/commerce-types';

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue: unknown[]; loaded: boolean; version: string; push: unknown };
declare global { interface Window { dataLayer?: unknown[]; fbq?: Fbq; _fbq?: Fbq } }

export type AdItem = { item_id: string; item_name: string; price: number; quantity: number; item_variant?: string };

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

// Payment step submitted: report payment choice under existing consent rules.
export async function adAddPaymentInfo(cart: Cart, method: string, _details: { email: string; phone: string; firstName: string; lastName: string }) {
  const items = cart.items.map((item) => cartItem(item));
  const value = money(cart.total, cart.minorUnit);
  google('add_payment_info', { currency: cart.currency, value, payment_type: method, items });
  meta('AddPaymentInfo', { ...metaContents(items), value, currency: cart.currency });
}

function cookie(name: string) { return document.cookie.split('; ').find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1) ?? ''; }

/**
 * Independent consent-checked attempts for the currently bound order.
 * Saved order totals replace the legacy, unbound checkout snapshot; Meta still uses gross.
 */
export function createPurchaseAttempts() {
  return makePurchaseAttempts({
    storage: {
      getItem: key => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
    },
    consent,
    google: (data, identity) => {
      const allowed = metaAllowed();
      const user_data = allowed && identity ? { ...(identity.em ? { sha256_email_address: identity.em } : {}),
        ...(identity.ph ? { sha256_phone_number: identity.ph } : {}) } : null;
      google('purchase', data, { user_data });
      // Clear GTM's data model immediately after this event; never persist identity in storage.
      if (window.dataLayer) window.dataLayer.push({ user_data: null });
    },
    googleIdentity: async order => {
      if (!metaAllowed()) return null;
      const eventId = 'purchase-' + order.number;
      try {
        const response = await fetch('/api/conversion/identity', { method:'POST', cache:'no-store',
          headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ id:order.id, eventId }),
          signal:AbortSignal.timeout(3000) });
        if (!response.ok || response.status===204 || !metaAllowed()) return null;
        return readIdentity(await response.json(), order.id, eventId, 'google');
      } catch { return null; }
    },
    pixel: (data, eventId) => window.fbq!('track', 'Purchase', data, { eventID: eventId }),
    capi: data => fetch('/api/conversion', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      keepalive: true, body: JSON.stringify(data) }),
    whenPixelReady: whenPixel,
    schedule: (callback, ms) => { setTimeout(callback, ms); },
    matchContext: () => ({ fbp: cookie('_fbp'), fbc: cookie('_fbc'), url: location.href }),
  });
}
