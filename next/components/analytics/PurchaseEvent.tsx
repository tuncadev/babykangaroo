'use client';
import { useEffect, useRef } from 'react';
import { createPurchaseAttempts } from '@/lib/ads';
import type { OrderResult } from '@/lib/checkout-types';
type PurchaseOrder = Pick<OrderResult, 'id' | 'number' | 'outcome' | 'total' | 'currency' | 'test' | 'analyticsReceipt'>;

/** Buyer's current authorized order; no customer or payment credentials. */
export default function PurchaseEvent({ order }: { order: PurchaseOrder }) {
  const attempts = useRef<ReturnType<typeof createPurchaseAttempts> | null>(null);
  useEffect(() => {
    const instance = createPurchaseAttempts();
    attempts.current = instance;
    const refresh = () => instance.refresh();
    window.addEventListener('bk:consent', refresh);
    // New purchase processing will never use historical unbound checkout snapshots.
    try { sessionStorage.removeItem('bk-ad-checkout'); } catch { /* optional legacy storage */ }
    return () => { window.removeEventListener('bk:consent', refresh); instance.dispose(); attempts.current = null; };
  }, []);
  useEffect(() => { attempts.current?.update(order); }, [order]);
  return null;
}
