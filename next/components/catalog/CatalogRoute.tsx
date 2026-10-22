import { requireCatalog } from '@/lib/storefront-data';
import { flatCategories, type Category } from '@/lib/homepage-types';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CatalogPage from './CatalogPage';
import JsonLd from '@/components/seo/JsonLd';
import { categoryProducts } from '@/lib/catalog-facets';
import { breadcrumbSchema, categoryLabel, categoryTrail, collectionSchema } from '@/lib/schema';

/** The catalogue category for a /catalog/<slug> path, or undefined when no category has that slug. */
export async function catalogCategory(slug: string): Promise<Category | undefined> {
  return flatCategories((await requireCatalog()).categories).find((category) => category.slug === slug);
}

/** A category page's label (lib/schema.ts categoryLabel) and its number of published products, for metadata. */
export async function categoryFacts(category: Category) {
  const data = await requireCatalog();
  return { label: categoryLabel(category, flatCategories(data.categories)), count: categoryProducts(data.products, data.categories, category).length };
}

export default async function CatalogRoute({ category }: { category?: Category }) {
  const data = await requireCatalog();
  const all = flatCategories(data.categories);
  const label = category && categoryLabel(category, all);
  const trail = category ? categoryTrail(category, all) : [];
  const schema = [
    collectionSchema(label ?? 'Каталог меблів', category?.url ?? '/catalog', category?.description ?? '', categoryProducts(data.products, data.categories, category)),
    breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Каталог', path: '/catalog' }, ...trail.map((item) => ({ name: categoryLabel(item, all), path: item.url }))]),
  ];
  return <StorefrontShell><JsonLd data={schema} /><CatalogPage products={data.summaries} categories={data.categories} unavailable={data.unavailable} category={category} label={label} /></StorefrontShell>;
}
