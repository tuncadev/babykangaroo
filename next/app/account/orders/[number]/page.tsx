import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import OrderDetail from '@/components/account/OrderDetail';
import OrderStatus from '@/components/account/OrderStatus';
import { customerOrder, requireCustomer } from '@/lib/account-server';
import { orderDate } from '@/lib/account-types';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Замовлення — BabyKangaroo', robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<{ pay?: string }> }) {
  const { number } = await params;
  const customer = await requireCustomer(`/account/orders/${encodeURIComponent(number)}`);
  const order = await customerOrder(number);
  if (!order) notFound();
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb={order.number} parent={{ href: '/account/orders', label: 'Замовлення' }} eyebrow={`ЗАМОВЛЕННЯ ВІД ${orderDate(order.date).toUpperCase()}`} title={order.number} aside={<OrderStatus status={order.status} />} />
    <section className="container account-layout">
      <AccountNav customer={customer} current="orders" />
      <div className="account-main"><OrderDetail order={order} payFailed={(await searchParams).pay === 'failed'} /></div>
    </section>
  </main></StorefrontShell>;
}
