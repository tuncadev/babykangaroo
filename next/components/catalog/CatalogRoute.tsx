import { getStorefrontData } from '@/lib/storefront-data';
import { flatCategories, type Category } from '@/lib/homepage-types';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CatalogPage from './CatalogPage';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, categoryTrail, collectionSchema } from '@/lib/schema';

/** The catalogue category for a /catalog/<slug> path, or undefined when no category has that slug. */
export async function catalogCategory(slug: string): Promise<Category | undefined> {
  return flatCategories((await getStorefrontData()).categories).find((category) => category.slug === slug);
}

export default async function CatalogRoute({ category }: { category?: Category }) {
  const data = await getStorefrontData();
  const listed = data.products.filter((product) => !product.draft && (!category || product.categoryIds.includes(category.id)));
  const trail = category ? categoryTrail(category, flatCategories(data.categories)) : [];
  const schema = [
    collectionSchema(category?.name ?? 'Каталог меблів', category?.url ?? '/catalog', category?.description ?? '', listed),
    breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Каталог', path: '/catalog' }, ...trail.map((item) => ({ name: item.name, path: item.url }))]),
  ];
  return <StorefrontShell><JsonLd data={schema} /><CatalogPage products={data.summaries} categories={data.categories} unavailable={data.unavailable} category={category} /></StorefrontShell>;
}
