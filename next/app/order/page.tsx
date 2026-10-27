import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import OrderDetail from '@/components/account/OrderDetail';
import { emailOrder } from '@/lib/email-order';
import { ORDER_COOKIE } from '@/lib/checkout-server';
import '@/styles/account.css';
import '@/styles/checkout.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Ваше замовлення — BabyKangaroo', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** Guest and registered recipients see this order only; no cart clearing, attribution or purchase events. */
export default async function EmailOrderPage({ searchParams }: { searchParams: Promise<{ link?: string; retry?: string }> }) {
  const query = await searchParams;
  let order = null;
  let unavailable = query.link === 'unavailable';
  if (!query.link) {
    try { order = await emailOrder((await cookies()).get(ORDER_COOKIE)?.value); } catch { unavailable = true; }
  }
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Замовлення" eyebrow="ВАШЕ ЗАМОВЛЕННЯ" title={order ? `№${order.number}` : 'Не вдалося відкрити замовлення'} />
    <section className="container" style={{ paddingBottom: '48px' }}>
      {order ? <OrderDetail order={order} payFailed={query.retry === 'failed'} guest /> : <div className="account-panel">
        <p>{unavailable ? 'Сервіс замовлень тимчасово недоступний. Спробуйте відкрити лист трохи згодом.' : 'Посилання недійсне або термін його дії минув. Увійдіть до свого кабінету або напишіть нам, вказавши номер замовлення.'}</p>
        <Link className="button button-dark" href="/contacts">Написати нам</Link>{' '}<Link className="text-link" href="/account/orders">Мої замовлення</Link>
      </div>}
    </section>
  </main></StorefrontShell>;
}
