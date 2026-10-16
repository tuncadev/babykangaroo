import CatalogRoute from '@/components/catalog/CatalogRoute';
import { pageMetadata } from '@/lib/seo';
// Filter and search query URLs share this canonical: the clean catalogue.
export const metadata = pageMetadata({ title: 'Каталог меблів — BabyKangaroo', description: 'Дитячі меблі Viorina Deko: категорії, кольори та ціни.', path: '/catalog' });
export default function Page() { return <CatalogRoute />; }
