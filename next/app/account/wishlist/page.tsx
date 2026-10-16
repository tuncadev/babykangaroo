import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AccountHero from '@/components/account/AccountHero';
import AccountNav from '@/components/account/AccountNav';
import WishlistPanel from '@/components/account/WishlistPanel';
import { requireCustomer } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Обране — BabyKangaroo', robots: { index: false, follow: false } };

export default async function AccountWishlistPage() {
  const customer = await requireCustomer('/account/wishlist');
  return <StorefrontShell><main id="main" className="account-page">
    <AccountHero breadcrumb="Обране" parent={{ href: '/account', label: 'Кабінет' }} eyebrow="ЗБЕРЕЖЕНІ ІДЕЇ" title={<>Обране<span className="red-dot">.</span></>} lead="Меблі, до яких хочеться повернутися." />
    <section className="container account-layout">
      <AccountNav customer={customer} current="wishlist" />
      <div className="account-main"><WishlistPanel /></div>
    </section>
  </main></StorefrontShell>;
}
