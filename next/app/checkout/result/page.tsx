import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CheckoutResult from '@/components/checkout/CheckoutResult';
import CheckoutResultError from '@/components/checkout/CheckoutResultError';
import { CART_COOKIE } from '@/lib/cart-server';
import { ORDER_COOKIE, clearCart, orderAction } from '@/lib/checkout-server';
import { ACCOUNT_COOKIE, claimOrder, currentCustomer } from '@/lib/account-server';
import { CONSENT_COOKIE, parseConsent } from '@/lib/consent';
import type { OrderResult } from '@/lib/checkout-types';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Замовлення — BabyKangaroo', robots: { index: false, follow: false } };
/**
 * Where customers land after the payment page or an offline order. One route, one view per state (paid, pending,
 * failed, accepted, bank transfer, error); the state is re-read from WordPress and the provider, never from the URL.
 */
export default async function ResultPage({ searchParams }: { searchParams: Promise<{ retry?: string }> }) {
  const store = await cookies();
  let order: OrderResult | null = null, unavailable = false;
  const consent = parseConsent(store.get(CONSENT_COOKIE)?.value);
  try { order = await orderAction(store.get(ORDER_COOKIE)?.value, 'sync', !!(consent?.analytics || consent?.marketing)); } catch { unavailable = true; }
  if (order && (order.outcome === 'paid' || order.outcome === 'accepted' || order.outcome === 'bank')) await clearCart(store.get(CART_COOKIE)?.value);
  // Signed-in shoppers continue to the order in their account (signing in after ordering attaches it too).
  let accountHref = '';
  if (order && await currentCustomer().catch(() => null)) {
    const [id, key] = (store.get(ORDER_COOKIE)?.value ?? '').split('.');
    await claimOrder(store.get(ACCOUNT_COOKIE)?.value, Number(id), key ?? '');
    accountHref = `/account/orders/${encodeURIComponent(order.number)}`;
  }
  return <StorefrontShell><main id="main">{order ? <CheckoutResult order={order} retryFailed={(await searchParams).retry === 'failed'} accountHref={accountHref} />
    : <CheckoutResultError reason={unavailable ? 'unavailable' : 'missing'} />}
  </main></StorefrontShell>;
}
