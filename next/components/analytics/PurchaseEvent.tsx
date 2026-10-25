'use client';
import { useEffect } from 'react';
import { adPurchase } from '@/lib/ads';

/** Purchase for the ad tags on the order result page (paid, accepted or awaiting a bank transfer); once per order. */
export default function PurchaseEvent({ number, total, currency }: { number: string; total: number; currency: string }) {
  useEffect(() => { adPurchase({ number, total, currency }); }, [number, total, currency]);
  return null;
}
