import { NextRequest, NextResponse, after } from 'next/server';
import { recordEvents, type TrackEvent } from '@/lib/tracking-server';

const SOURCES = new Set(['direct', 'search', 'internal']);

function valid(event: any): TrackEvent | null {
  if (!event || typeof event !== 'object') return null;
  const product = Number.isSafeInteger(event.product) && event.product > 0 ? event.product : 0;
  if (event.type === 'view' && product && SOURCES.has(event.source)) return { type: 'view', product, source: event.source };
  if (event.type === 'live' && typeof event.tab === 'string' && /^[a-z0-9]{12,24}$/.test(event.tab) && typeof event.path === 'string' && event.path.startsWith('/'))
    return { type: 'live', tab: event.tab, path: event.path.slice(0, 200) };
  if ((event.type === 'search' || event.type === 'search_click') && typeof event.query === 'string' && event.query.trim().length >= 2)
    return { type: event.type, query: event.query.trim().slice(0, 80), results: Number.isSafeInteger(event.results) && event.results >= 0 ? Math.min(event.results, 9999) : 0 };
  return null;
}

// Browser beacons for product views, searches and live heartbeats. Add-to-cart is recorded by /api/cart itself.
export async function POST(request: NextRequest) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse(null, { status: 403 });
  const text = await request.text();
  if (text.length > 4000) return new NextResponse(null, { status: 413 });
  let input: unknown;
  try { input = JSON.parse(text); } catch { return new NextResponse(null, { status: 400 }); }
  const events = (Array.isArray(input) ? input : [input]).slice(0, 5).map(valid).filter((event): event is TrackEvent => event !== null);
  if (events.length) after(() => recordEvents(request, events));
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
