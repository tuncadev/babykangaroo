'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
/** Re-reads the order every 10 seconds while the buyer approves the installment purchase in the monobank app (up to 15 minutes). */
export default function ResultRefresh() {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started > 15 * 60 * 1000) window.clearInterval(timer);
      else router.refresh();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
