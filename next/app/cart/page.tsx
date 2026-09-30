import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CartView from '@/components/commerce/CartView';
export const metadata: Metadata = { title: 'Кошик — BabyKangaroo', robots: { index: false, follow: false } };
export default function CartPage() {
  return <StorefrontShell><main id="main" className="section container commerce-page"><header className="commerce-page__heading"><span className="eyebrow">ОБРАНІ МЕБЛІ</span><h1>Ваш кошик<span className="red-dot">.</span></h1></header><CartView /></main></StorefrontShell>;
}
