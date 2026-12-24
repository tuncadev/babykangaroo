import { buildProductMetadata, renderProductPage } from '@/lib/product-page';
type Props = { params: Promise<{ slug: string }> };
// Render on first visit, then use the existing storefront ISR cache.
export async function generateStaticParams() { return []; }
export async function generateMetadata({ params }: Props) {
  return buildProductMetadata((await params).slug);
}
export default async function ProductPage({ params }: Props) {
  return renderProductPage((await params).slug);
}
