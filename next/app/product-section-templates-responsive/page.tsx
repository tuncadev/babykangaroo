import StorefrontShell from '@/components/storefront/StorefrontShell';
import ProductTemplates from '@/components/showcases/ProductTemplates';
import { getStorefrontData } from '@/lib/storefront-data';
export const metadata = { title: 'Шаблони продуктових секцій — BabyKangaroo', robots: { index: false, follow: false } };
export default async function Page() {
  const { products } = await getStorefrontData();
  return <StorefrontShell><ProductTemplates products={products} /></StorefrontShell>;
}
