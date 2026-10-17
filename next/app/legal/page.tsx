import LegalPage from '@/components/pages/LegalPage';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({ title: 'Правила магазину — BabyKangaroo', description: 'Публічна оферта, оплата і доставка, обмін і повернення, гарантія, конфіденційність, cookies та реквізити продавця інтернет-магазину дитячих меблів BabyKangaroo.', path: '/legal' });
export default function Page() { return <LegalPage />; }
