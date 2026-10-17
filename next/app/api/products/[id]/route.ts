import { NextRequest, NextResponse } from 'next/server';
import { getStorefrontData } from '@/lib/storefront-data';

// Quick-view details (photos and short text), loaded when the dialog opens; pages only carry product summaries.
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  const { products, unavailable, preview } = await getStorefrontData();
  const product = Number.isInteger(id) ? products.find((item) => item.id === id) : undefined;
  if (!product) return NextResponse.json({ error: unavailable ? 'Товар тимчасово недоступний.' : 'Товар не знайдено.' }, { status: unavailable ? 503 : 404, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json({ gallery: product.gallery, excerpt: product.excerpt }, { headers: { 'Cache-Control': preview ? 'private, no-store' : 'public, max-age=60, stale-while-revalidate=60' } });
}
