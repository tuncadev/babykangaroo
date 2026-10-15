import { NextRequest, NextResponse } from 'next/server';
import { getStorefrontData } from '@/lib/storefront-data';
import { searchProducts } from '@/lib/product-search';
import { productUrl } from '@/lib/product-url';

const MIN_QUERY = 2;
const LIMIT = 5;

// Header suggestions: up to 5 products from the same cached catalog the pages render.
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('q') ?? '').slice(0, 80).trim();
  if (query.length < MIN_QUERY) return NextResponse.json({ products: [], total: 0 });
  const { products, unavailable, preview } = await getStorefrontData();
  if (unavailable) return NextResponse.json({ error: 'Пошук тимчасово недоступний.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const found = searchProducts(products, query);
  return NextResponse.json({
    total: found.length,
    products: found.slice(0, LIMIT).map((product) => ({
      id: product.id, name: product.name, url: productUrl(product), image: product.image, imageAlt: product.imageAlt,
      price: product.price, variable: product.variable, category: product.categoryLabel,
    })),
  }, { headers: { 'Cache-Control': preview ? 'private, no-store' : 'public, max-age=60, stale-while-revalidate=60' } });
}
