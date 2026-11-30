import CatalogRoute, { catalogFacts } from '@/components/catalog/CatalogRoute';
import { pageMetadata } from '@/lib/seo';
import { catalogPagination, type CatalogQuery } from '@/lib/catalog-pagination';

type Props = { searchParams: Promise<CatalogQuery> };
export async function generateMetadata({ searchParams }: Props) {
  const { count } = await catalogFacts();
  const paging = catalogPagination(await searchParams, '/catalog', count);
  return pageMetadata({
    title: 'Каталог меблів — BabyKangaroo',
    description: 'Дитячі меблі Viorina Deko: категорії, кольори та ціни.',
    path: paging.path, noindex: paging.noindex,
  });
}

export default async function Page({ searchParams }: Props) {
  return <CatalogRoute query={await searchParams} />;
}
