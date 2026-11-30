import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CatalogRoute, { catalogCategory, catalogFacts } from '@/components/catalog/CatalogRoute';
import { pageMetadata } from '@/lib/seo';
import { plural } from '@/lib/account-types';
import { categoryShareImage } from '@/lib/share-cards';

import { catalogPagination, type CatalogQuery } from '@/lib/catalog-pagination';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<CatalogQuery> };

/** A category page: /catalog/<transliterated category slug> (owner decision 2026-10-16). */
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const category = await catalogCategory((await params).slug);
  if (!category) return { title: 'Категорію не знайдено — BabyKangaroo', robots: { index: false, follow: false } };
  const { label, count } = await catalogFacts(category);
  const paging = catalogPagination(await searchParams, category.url, count);
  return pageMetadata({ title: categoryTitle(label), description: category.description || categoryDescription(label, count), path: paging.path, noindex: paging.noindex, image: categoryShareImage(category, label) });
}

/** «Комоди Drive — дитячі меблі Viorina Deko | BabyKangaroo»; without the brand when that runs past a search-result title. */
function categoryTitle(label: string) {
  const title = `${label} — дитячі меблі Viorina Deko | BabyKangaroo`;
  return title.length <= 65 ? title : `${label} — дитячі меблі | BabyKangaroo`;
}

/** Default description when the category has none in WordPress. Only branch delivery is free (courier is charged). */
function categoryDescription(label: string, count: number) {
  const models = count ? `${count} ${plural(count, ['модель', 'моделі', 'моделей'])}` : 'моделі';
  return `${label}: ${models} Viorina Deko з безкоштовною доставкою у відділення Нової пошти. Кольори, розміри та ціни в BabyKangaroo.`;
}

export default async function Page({ params, searchParams }: Props) {
  const category = await catalogCategory((await params).slug);
  if (!category) notFound();
  return <CatalogRoute category={category} query={await searchParams} />;
}
