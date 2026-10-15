import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CheckoutHero from '@/components/checkout/CheckoutHero';
import DeliveryForm from '@/components/checkout/DeliveryForm';
export const metadata: Metadata = { title: 'Доставка — BabyKangaroo', description: 'Доставка замовлення BabyKangaroo — контактні дані, спосіб і адреса отримання.', robots: { index: false, follow: false } };
export default function DeliveryPage() {
  return <StorefrontShell><main id="main"><CheckoutHero step={2} title="Доставка" eyebrow="КУДИ ДОСТАВИТИ МЕБЛІ" /><DeliveryForm /></main></StorefrontShell>;
}
