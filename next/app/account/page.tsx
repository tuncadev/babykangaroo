import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import { requireCustomer } from '@/lib/account-server';
import { memberSince } from '@/lib/account-types';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Особистий кабінет — BabyKangaroo', robots: { index: false, follow: false } };

export default async function AccountPage() {
  const customer = await requireCustomer('/account');
  const since = memberSince(customer.registered);
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Кабінет" eyebrow="ОСОБИСТИЙ КАБІНЕТ" title={<>Привіт, {customer.firstName || 'друже'}<span className="red-dot">!</span></>}
      lead={`${since ? `Ви з нами з ${since}. ` : ''}Тут усе про ваші замовлення й ідеї для дитячої.`} />
    <section className="container account-layout">
      <AccountNav customer={customer} current="overview" />
      <div className="account-main"></div>
    </section>
  </main></StorefrontShell>;
}
