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
import { exactPublishedVariant } from '@/lib/linked-variant';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, productBreadcrumbs, productSchema } from '@/lib/schema';
import { flatCategories } from '@/lib/homepage-types';
import { getBusiness } from '@/lib/business';
import { productShareImage } from '@/lib/share-cards';

export async function buildProductMetadata(slug: string): Promise<Metadata> {
  const data = await requireCatalog();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) return { title: 'Товар не знайдено — BabyKangaroo', robots: { index: false, follow: false } };
  // Drafts only appear in previews; neither is ever indexed, and drafts share the default image (no card route for them).
  return pageMetadata({ title: productTitle(product), description: productDescription(product), path: productUrl(product), image: product.draft ? undefined : productShareImage(product), noindex: data.preview || product.draft });
}

export async function renderProductPage(slug: string, variationId?: number) {
  const data = await requireCatalog();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) notFound();
  const related = data.summaries.filter((item) => item.id !== product.id && item.categoryIds.some((id) => product.categoryIds.includes(id))).slice(0, 3);
  const breadcrumbs = productBreadcrumbs(product, flatCategories(data.categories));
  // Structured data for published products only; previews of drafts carry none.
  if (variationId !== undefined && (!product.variable || product.draft || data.preview)) notFound();
  const variants = product.variable && !product.draft
    ? await getVariants(product.id, { required: variationId !== undefined }) : [];
  const selected = variationId === undefined ? undefined
    : exactPublishedVariant(variants, product.id, variationId);
  if (variationId !== undefined && !selected) notFound();
  const schema = product.draft ? [] : [
    productSchema(product, variants, await getBusiness()),
    breadcrumbSchema(breadcrumbs),
  ];
  return <StorefrontShell>{schema.length > 0 && <JsonLd data={schema} />}<ProductViewTracker product={product.id} name={product.name} price={selected?.price ?? product.price} category={product.categoryLabel} /><ProductDetail key={selected ? product.id + ':' + selected.id : product.id} product={product} related={related} breadcrumbs={breadcrumbs} initialVariant={selected} /></StorefrontShell>;
}
