import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import OrdersList from '@/components/account/OrdersList';
import { customerOrders, requireCustomer } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Мої замовлення — BabyKangaroo', robots: { index: false, follow: false } };

export default async function OrdersPage() {
  const customer = await requireCustomer('/account/orders');
  const summary = await customerOrders(100);
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Замовлення" parent={{ href: '/account', label: 'Кабінет' }} eyebrow="ІСТОРІЯ ПОКУПОК" title={<>Мої замовлення<span className="red-dot">.</span></>} lead="Статуси, номери ТТН і швидке повторення покупок." />
    <section className="container account-layout">
      <AccountNav customer={customer} current="orders" counts={{ orders: summary.total }} />
      <div className="account-main"><OrdersList orders={summary.orders} /></div>
    </section>
  </main></StorefrontShell>;
}
