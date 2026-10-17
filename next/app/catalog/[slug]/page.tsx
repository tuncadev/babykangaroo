import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CatalogRoute, { catalogCategory } from '@/components/catalog/CatalogRoute';
import { pageMetadata } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };
// None at build time (the build has no production data); each page is rendered on first visit, then cached (ISR).
export async function generateStaticParams() { return []; }

/** A category page: /catalog/<transliterated category slug> (owner decision 2026-10-16). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await catalogCategory((await params).slug);
  if (!category) return { title: 'Категорію не знайдено — BabyKangaroo', robots: { index: false, follow: false } };
  return pageMetadata({ title: `${category.name} — BabyKangaroo`, description: category.description || `${category.name}: дитячі меблі Viorina Deko в BabyKangaroo — кольори, розміри та ціни.`, path: category.url, image: category.image });
}

export default async function Page({ params }: Props) {
  const category = await catalogCategory((await params).slug);
  if (!category) notFound();
  return <CatalogRoute category={category} />;
}
