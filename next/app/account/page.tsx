import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import AccountOverview from '@/components/account/AccountOverview';
import { customerAddresses, customerOrders, requireCustomer } from '@/lib/account-server';
import { memberSince } from '@/lib/account-types';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Особистий кабінет — BabyKangaroo', robots: { index: false, follow: false } };

export default async function AccountPage() {
  const customer = await requireCustomer('/account');
  const since = memberSince(customer.registered);
  const [summary, addresses] = await Promise.all([customerOrders(3), customerAddresses()]);
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Кабінет" eyebrow="ОСОБИСТИЙ КАБІНЕТ" title={<>Привіт, {customer.firstName || 'друже'}<span className="red-dot">!</span></>}
      lead={`${since ? `Ви з нами з ${since}. ` : ''}Тут усе про ваші замовлення й ідеї для дитячої.`} />
    <section className="container account-layout">
      <AccountNav customer={customer} current="overview" counts={{ orders: summary.total, addresses: addresses.length }} />
      <div className="account-main"><AccountOverview customer={customer} summary={summary} addresses={addresses} /></div>
    </section>
  </main></StorefrontShell>;
}
