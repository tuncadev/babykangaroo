import { notFound } from 'next/navigation';
import { buildProductMetadata, renderProductPage } from '@/lib/product-page';
type Props = { params: Promise<{ slug: string; variantId: string }> };
// Use a path segment as the per-variant cache key, not request-time searchParams.
export async function generateStaticParams() { return []; }
export async function generateMetadata({ params }: Props) {
  return buildProductMetadata((await params).slug);
}
export default async function ProductVariantPage({ params }: Props) {
  const { slug, variantId } = await params;
  if (!/^[1-9][0-9]{0,9}$/.test(variantId)) notFound();
  return renderProductPage(slug, Number(variantId));
}
