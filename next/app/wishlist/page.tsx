import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import WishlistView from '@/components/commerce/WishlistView';
export const metadata: Metadata = { title: 'Обране — BabyKangaroo', robots: { index: false, follow: false } };
export default function WishlistPage() {
  return <StorefrontShell><main id="main" className="section container commerce-page"><header className="commerce-page__heading"><span className="eyebrow">МАЛЕНЬКИЙ СПИСОК ВЕЛИКИХ МРІЙ</span><h1>Ваше обране<span className="red-dot">.</span></h1></header><WishlistView /></main></StorefrontShell>;
}
