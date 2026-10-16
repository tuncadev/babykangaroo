import { getStorefrontData } from '@/lib/storefront-data';
import { flatCategories, type Category } from '@/lib/homepage-types';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CatalogPage from './CatalogPage';

/** The catalogue category for a /catalog/<slug> path, or undefined when no category has that slug. */
export async function catalogCategory(slug: string): Promise<Category | undefined> {
  return flatCategories((await getStorefrontData()).categories).find((category) => category.slug === slug);
}

export default async function CatalogRoute({ category }: { category?: Category }) {
  const data = await getStorefrontData();
  return <StorefrontShell><CatalogPage products={data.products} categories={data.categories} unavailable={data.unavailable} category={category} /></StorefrontShell>;
}
