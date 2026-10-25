import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireCatalog } from '@/lib/storefront-data';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import ProductDetail from '@/components/product/ProductDetail';
import ProductViewTracker from '@/components/product/ProductViewTracker';
import { pageMetadata } from '@/lib/seo';
import { productUrl } from '@/lib/product-url';
import { productDescription, productTitle } from '@/lib/product-seo';
import { getVariants } from '@/lib/variants';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, productBreadcrumbs, productSchema } from '@/lib/schema';
import { flatCategories } from '@/lib/homepage-types';
import { getBusiness } from '@/lib/business';
import { productShareImage } from '@/lib/share-cards';
type Props = { params: Promise<{ slug: string }> };
// None at build time (the build has no production data); each page is rendered on first visit, then cached (ISR).
export async function generateStaticParams() { return []; }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await requireCatalog();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) return { title: 'Товар не знайдено — BabyKangaroo', robots: { index: false, follow: false } };
  // Drafts only appear in previews; neither is ever indexed, and drafts share the default image (no card route for them).
  return pageMetadata({ title: productTitle(product), description: productDescription(product), path: productUrl(product), image: product.draft ? undefined : productShareImage(product), noindex: data.preview || product.draft });
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const data = await requireCatalog();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) notFound();
  const related = data.summaries.filter((item) => item.id !== product.id && item.categoryIds.some((id) => product.categoryIds.includes(id))).slice(0, 3);
  const breadcrumbs = productBreadcrumbs(product, flatCategories(data.categories));
  // Structured data for published products only; previews of drafts carry none.
  const schema = product.draft ? [] : [
    productSchema(product, product.variable ? await getVariants(product.id) : [], await getBusiness()),
    breadcrumbSchema(breadcrumbs),
  ];
  return <StorefrontShell>{schema.length > 0 && <JsonLd data={schema} />}<ProductViewTracker product={product.id} name={product.name} price={product.price} category={product.categoryLabel} /><ProductDetail product={product} related={related} breadcrumbs={breadcrumbs} /></StorefrontShell>;
}
