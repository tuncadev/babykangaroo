import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { currentCustomer } from '@/lib/account-server';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import WishlistView from '@/components/commerce/WishlistView';
export const metadata: Metadata = { title: 'Обране — BabyKangaroo', robots: { index: false, follow: false } };
/** The public wishlist for guests; signed-in shoppers keep theirs in the account (footer and old links land here). */
export default async function WishlistPage() {
  if (await currentCustomer().catch(() => null)) redirect('/account/wishlist');
  return <StorefrontShell><main id="main" className="section container commerce-page"><header className="commerce-page__heading"><span className="eyebrow">МАЛЕНЬКИЙ СПИСОК ВЕЛИКИХ МРІЙ</span><h1>Ваше обране<span className="red-dot">.</span></h1></header><WishlistView /></main></StorefrontShell>;
}
