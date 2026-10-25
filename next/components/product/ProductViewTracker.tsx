'use client';
import { useEffect } from 'react';
import { trackProductView } from '@/lib/tracking';
import { adViewItem } from '@/lib/ads';
import { site } from '@/lib/site';

export default function ProductViewTracker({ product, name, price, category }: { product: number; name: string; price: number | null; category: string }) {
  useEffect(() => { trackProductView(product); adViewItem({ id: product, name, price, category }, site.currency); }, [product, name, price, category]);
  return null;
}
