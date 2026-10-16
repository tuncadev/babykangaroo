import type { Metadata } from 'next';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CheckoutHero from '@/components/checkout/CheckoutHero';
import DeliveryForm, { type CheckoutAccount } from '@/components/checkout/DeliveryForm';
import { currentCustomer, customerAddresses } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Доставка — BabyKangaroo', description: 'Доставка замовлення BabyKangaroo — контактні дані, спосіб і адреса отримання.', robots: { index: false, follow: false } };
/** Signed-in shoppers get their profile and saved addresses; checkout works the same without them. */
async function checkoutAccount(): Promise<CheckoutAccount | null> {
  try {
    const customer = await currentCustomer();
    if (!customer) return null;
    return { email: customer.email, firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone, addresses: await customerAddresses() };
  } catch {
    return null;
  }
}

export default async function DeliveryPage() {
  return <StorefrontShell><main id="main"><CheckoutHero step={2} title="Доставка" eyebrow="КУДИ ДОСТАВИТИ МЕБЛІ" /><DeliveryForm account={await checkoutAccount()} /></main></StorefrontShell>;
}
