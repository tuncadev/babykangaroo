import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import ProfileForms from '@/components/account/ProfileForms';
import { requireCustomer } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Профіль — BabyKangaroo', robots: { index: false, follow: false } };

export default async function ProfilePage() {
  const customer = await requireCustomer('/account/profile');
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Профіль" parent={{ href: '/account', label: 'Кабінет' }} eyebrow="НАЛАШТУВАННЯ" title={<>Профіль<span className="red-dot">.</span></>} lead="Особисті дані, пароль і сповіщення." />
    <section className="container account-layout">
      <AccountNav customer={customer} current="profile" />
      <div className="account-main"><ProfileForms customer={customer} /></div>
    </section>
  </main></StorefrontShell>;
}
