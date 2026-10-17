import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStorefrontData } from '@/lib/storefront-data';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import ProductDetail from '@/components/product/ProductDetail';
import ProductViewTracker from '@/components/product/ProductViewTracker';
import { pageMetadata } from '@/lib/seo';
import { productUrl } from '@/lib/product-url';
import { money } from '@/lib/homepage-types';
import { getVariants } from '@/lib/variants';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, productSchema } from '@/lib/schema';
import { getBusiness } from '@/lib/business';
type Props = { params: Promise<{ slug: string }> };
// None at build time (the build has no production data); each page is rendered on first visit, then cached (ISR).
export async function generateStaticParams() { return []; }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefrontData();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) return { title: 'Товар не знайдено — BabyKangaroo', robots: { index: false, follow: false } };
  const price = product.price === null ? '' : ` Ціна ${product.variable && product.priceMax !== product.price ? 'від ' : ''}${money(product.price)}.`;
  const description = product.excerpt || product.description || `${product.name} — дитячі меблі ${product.categoryLabel ? `(${product.categoryLabel}) ` : ''}Viorina Deko в BabyKangaroo.${price}`;
  // Drafts only appear in previews; neither is ever indexed.
  return pageMetadata({ title: `${product.name} — BabyKangaroo`, description, path: productUrl(product), image: product.image, noindex: data.preview || product.draft });
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const data = await getStorefrontData();
  if (data.unavailable) return <StorefrontShell><main id="main" className="section container"><h1>Каталог тимчасово недоступний</h1><p>Спробуйте відкрити сторінку пізніше.</p></main></StorefrontShell>;
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) notFound();
  const related = data.summaries.filter((item) => item.id !== product.id && item.categoryIds.some((id) => product.categoryIds.includes(id))).slice(0, 3);
  // Structured data for published products only; previews of drafts carry none.
  const schema = product.draft ? [] : [
    productSchema(product, product.variable ? await getVariants(product.id) : [], await getBusiness()),
    breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Каталог', path: '/catalog' }, { name: product.name, path: productUrl(product) }]),
  ];
  return <StorefrontShell>{schema.length > 0 && <JsonLd data={schema} />}<ProductViewTracker product={product.id} /><ProductDetail product={product} related={related} /></StorefrontShell>;
}
