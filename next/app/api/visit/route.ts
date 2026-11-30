import { NextRequest, NextResponse, after } from 'next/server';
import { classifySource } from '@/lib/traffic-sources';
import { countable, recordEvents } from '@/lib/tracking-server';

// One analytics beacon per browser tab or tagged URL. Return the classification for older storefront clients;
// current checkout attribution does not wait for this endpoint. Bots, previews and internal returns are not counted.
export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' };
  if (request.headers.get('sec-fetch-site') === 'cross-site') return new NextResponse(null, { status: 403, headers });
  const text = await request.text();
  if (text.length > 4000) return new NextResponse(null, { status: 413, headers });
  let input: { referrer?: unknown; url?: unknown };
  try { input = JSON.parse(text); } catch { return new NextResponse(null, { status: 400, headers }); }
  const url = typeof input?.url === 'string' ? input.url.slice(0, 2000) : '';
  let sameHost = false;
  try { sameHost = new URL(url).host === request.headers.get('host'); } catch {}
  if (!sameHost) return new NextResponse(null, { status: 400, headers });
  const source = classifySource({ referrer: typeof input.referrer === 'string' ? input.referrer.slice(0, 2000) : '', url, agent: request.headers.get('user-agent') ?? '' });
  if (!source) return NextResponse.json({}, { headers });
  if (countable(request)) after(() => recordEvents(request, [{ type: 'visit', ...source }]));
  return NextResponse.json(source, { headers });
}
