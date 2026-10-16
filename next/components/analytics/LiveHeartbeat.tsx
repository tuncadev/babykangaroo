'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { liveTab, track, trackVisit } from '@/lib/tracking';

const INTERVAL = 30000;

// «Live visitors» heartbeat: while the tab is visible, report the current path every 30 seconds.
export default function LiveHeartbeat() {
  const pathname = usePathname();
  // Where this tab's visitor came from, once per tab (sources report in Product Analytics).
  useEffect(() => { trackVisit(); }, []);
  useEffect(() => {
    const beat = () => { if (document.visibilityState === 'visible') track({ type: 'live', tab: liveTab(), path: pathname }); };
    beat();
    const timer = setInterval(beat, INTERVAL);
    document.addEventListener('visibilitychange', beat);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', beat); };
  }, [pathname]);
  return null;
}
