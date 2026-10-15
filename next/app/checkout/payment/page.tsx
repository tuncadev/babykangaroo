import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CheckoutHero from '@/components/checkout/CheckoutHero';
import PaymentForm from '@/components/checkout/PaymentForm';
import { paymentMethods } from '@/lib/checkout-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Оплата — BabyKangaroo', description: 'Оплата замовлення BabyKangaroo — оберіть спосіб оплати та перевірте замовлення.', robots: { index: false, follow: false } };
export default async function PaymentPage() {
  return <StorefrontShell><main id="main"><CheckoutHero step={3} title="Оплата" eyebrow="ОСТАННІЙ КРОК" /><PaymentForm methods={await paymentMethods()} /></main></StorefrontShell>;
}
