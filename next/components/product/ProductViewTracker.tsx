'use client';
import { useEffect } from 'react';
import { trackProductView } from '@/lib/tracking';

export default function ProductViewTracker({ product }: { product: number }) {
  useEffect(() => { trackProductView(product); }, [product]);
  return null;
}
