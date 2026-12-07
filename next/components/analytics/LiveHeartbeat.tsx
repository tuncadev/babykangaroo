'use client';
import { Suspense, useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { liveTab, track, trackVisit } from '@/lib/tracking';

const INTERVAL = 30000;

// The App Router preserves layouts across navigations. Observe both the pathname and query
// so a new tagged landing is registered even when only utm_content changes.
function VisitTracker() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => { trackVisit(); }, [pathname, query]);
  return null;
}

// «Live visitors» heartbeat: while the tab is visible, report the current path every 30 seconds.
export default function LiveHeartbeat() {
  const pathname = usePathname();
  useEffect(() => {
    const beat = () => { if (document.visibilityState === 'visible') track({ type: 'live', tab: liveTab(), path: pathname }); };
    beat();
    const timer = setInterval(beat, INTERVAL);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', beat); };
  }, [pathname]);
  return <Suspense fallback={null}><VisitTracker /></Suspense>;
}
