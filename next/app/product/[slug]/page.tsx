import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getStorefrontData } from '@/lib/storefront-data';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import ProductDetail from '@/components/product/ProductDetail';
import ProductViewTracker from '@/components/product/ProductViewTracker';
type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const data = await getStorefrontData();
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  return { title: product ? `${product.name} — BabyKangaroo` : 'Товар не знайдено — BabyKangaroo', description: product?.excerpt || undefined, ...(data.preview ? { robots: { index: false, follow: false } } : {}) };
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const data = await getStorefrontData();
  if (data.unavailable) return <StorefrontShell><main id="main" className="section container"><h1>Каталог тимчасово недоступний</h1><p>Спробуйте відкрити сторінку пізніше.</p></main></StorefrontShell>;
  const product = data.products.find((item) => item.slug === slug || decodeURIComponent(item.slug) === slug);
  if (!product) notFound();
  const related = data.products.filter((item) => item.id !== product.id && item.categoryIds.some((id) => product.categoryIds.includes(id))).slice(0, 3);
  return <StorefrontShell><ProductViewTracker product={product.id} /><ProductDetail product={product} related={related} /></StorefrontShell>;
}
