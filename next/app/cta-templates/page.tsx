import StorefrontShell from '@/components/storefront/StorefrontShell';
import CtaTemplates from '@/components/showcases/CtaTemplates';
import { getStorefrontData } from '@/lib/storefront-data';
export const metadata = { title: 'Шаблони CTA-секцій — BabyKangaroo', robots: { index: false, follow: false } };
export default async function Page() {
  const { categories } = await getStorefrontData();
  return <StorefrontShell><CtaTemplates categories={categories} /></StorefrontShell>;
}
