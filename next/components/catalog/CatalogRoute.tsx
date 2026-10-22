import { requireCatalog } from '@/lib/storefront-data';
import { flatCategories, type Category, type Product } from '@/lib/homepage-types';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CatalogPage from './CatalogPage';
import JsonLd from '@/components/seo/JsonLd';
import { buildTaxonomy, categorySelection, emptySelection, matches, traitsOf } from '@/lib/catalog-facets';
import { breadcrumbSchema, categoryLabel, categoryTrail, collectionSchema } from '@/lib/schema';

/** Published products of a category (all of them on /catalog). */
const listed = (products: Product[], category?: Category) => products.filter((product) => !product.draft && (!category || product.categoryIds.includes(category.id)));

/** The catalogue category for a /catalog/<slug> path, or undefined when no category has that slug. */
export async function catalogCategory(slug: string): Promise<Category | undefined> {
  return flatCategories((await requireCatalog()).categories).find((category) => category.slug === slug);
}

/** A category page's label (lib/schema.ts categoryLabel) and its number of published products, for metadata. */
export async function categoryFacts(category: Category) {
  const data = await requireCatalog();
  return { label: categoryLabel(category, flatCategories(data.categories)), count: shownCount(data.products, data.categories, category) };
}

/** How many published products the category page's grid shows before any other filter («Знайдено», CatalogPage). */
function shownCount(products: Product[], categories: Category[], category: Category) {
  const taxonomy = buildTaxonomy(categories);
  const selection = { ...emptySelection(), ...categorySelection([category.slug], taxonomy) };
  return products.filter((product) => !product.draft && matches({ product, traits: traitsOf(product) }, selection, taxonomy)).length;
}

export default async function CatalogRoute({ category }: { category?: Category }) {
  const data = await requireCatalog();
  const all = flatCategories(data.categories);
  const label = category && categoryLabel(category, all);
  const trail = category ? categoryTrail(category, all) : [];
  const schema = [
    collectionSchema(label ?? 'Каталог меблів', category?.url ?? '/catalog', category?.description ?? '', listed(data.products, category)),
    breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Каталог', path: '/catalog' }, ...trail.map((item) => ({ name: categoryLabel(item, all), path: item.url }))]),
  ];
  return <StorefrontShell><JsonLd data={schema} /><CatalogPage products={data.summaries} categories={data.categories} unavailable={data.unavailable} category={category} label={label} /></StorefrontShell>;
}
