import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CheckoutResult from '@/components/checkout/CheckoutResult';
import { CART_COOKIE } from '@/lib/cart-server';
import { ORDER_COOKIE, clearCart, orderAction } from '@/lib/checkout-server';
import type { OrderResult } from '@/lib/checkout-types';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Замовлення — BabyKangaroo', robots: { index: false, follow: false } };
/** Where customers land after the payment page or an offline order; the payment state is re-read from the provider. */
export default async function ResultPage({ searchParams }: { searchParams: Promise<{ retry?: string }> }) {
  const store = await cookies();
  let order: OrderResult | null = null, unavailable = false;
  try { order = await orderAction(store.get(ORDER_COOKIE)?.value, 'sync'); } catch { unavailable = true; }
  if (order && (order.outcome === 'paid' || order.outcome === 'accepted')) await clearCart(store.get(CART_COOKIE)?.value);
  return <StorefrontShell><main id="main">{order ? <CheckoutResult order={order} retryFailed={(await searchParams).retry === 'failed'} />
    : <section className="section checkout-result checkout-result--failed container"><div className="checkout-result-content"><span className="eyebrow">ЗАМОВЛЕННЯ</span><h1>{unavailable ? 'Не вдалося перевірити замовлення' : 'Замовлення не знайдено'}</h1><p>{unavailable ? 'Оновіть сторінку за хвилину. Якщо ви вже оплатили, замовлення збережене, і ми зв’яжемося з вами.' : 'Відкрийте цю сторінку в тому ж браузері, де оформлювали замовлення, або зателефонуйте нам.'}</p><div className="checkout-result-actions"><Link className="button button-dark" href="/cart">До кошика</Link></div></div></section>}
  </main></StorefrontShell>;
}
