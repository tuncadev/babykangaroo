import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import AddressBook from '@/components/account/AddressBook';
import { customerAddresses, requireCustomer } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Адреси доставки — BabyKangaroo', robots: { index: false, follow: false } };

export default async function AddressesPage() {
  const customer = await requireCustomer('/account/addresses');
  const addresses = await customerAddresses();
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Адреси" parent={{ href: '/account', label: 'Кабінет' }} eyebrow="КУДИ ДОСТАВЛЯТИ" title={<>Адреси доставки<span className="red-dot">.</span></>} lead="Збережіть відділення чи адресу — і оформлення займе хвилину." />
    <section className="container account-layout">
      <AccountNav customer={customer} current="addresses" counts={{ addresses: addresses.length }} />
      <div className="account-main"><AddressBook initial={addresses} /></div>
    </section>
  </main></StorefrontShell>;
}
