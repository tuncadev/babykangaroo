import LegalPage from '@/components/pages/LegalPage';
import { pageMetadata } from '@/lib/seo';
// Seller details come live from WordPress (lib/business.ts); never prerender a stale or empty copy.
export const dynamic = 'force-dynamic';
export const metadata = pageMetadata({ title: 'Правила магазину — BabyKangaroo', description: 'Публічна оферта, оплата і доставка, обмін і повернення, гарантія, конфіденційність, cookies та реквізити продавця інтернет-магазину дитячих меблів BabyKangaroo.', path: '/legal' });
export default function Page() { return <LegalPage />; }
