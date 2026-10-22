import StorefrontShell from '@/components/storefront/StorefrontShell';
import CtaTemplates from '@/components/showcases/CtaTemplates';
import { requireDesignTemplates } from '@/lib/design-templates';
import { getStorefrontData } from '@/lib/storefront-data';
import '@/styles/cta-templates.css';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Шаблони CTA-секцій — BabyKangaroo', robots: { index: false, follow: false } };
export default async function Page() {
  requireDesignTemplates();
  const { categories } = await getStorefrontData();
  return <StorefrontShell><CtaTemplates categories={categories} /></StorefrontShell>;
}
