import { NextRequest, NextResponse, after } from 'next/server';
import { ORDER_COOKIE, orderAction } from '@/lib/checkout-server';
import { CONSENT_COOKIE, parseConsent } from '@/lib/consent';
import { clientAddress } from '@/lib/bot-verify';
import { sameOrigin } from '@/lib/same-origin';
import { orderIdentity } from '@/lib/analytics-identity-server';

const COUNTED = new Set(['paid', 'accepted', 'bank']);

/**
 * Meta Conversions API Purchase for the order in the visitor's order cookie, sent with the browser Pixel's event ID so
 * Meta counts it once. Only with marketing consent; value and currency come from WordPress, never from the browser.
 * Browser-supplied contact hashes are intentionally ignored: they are not bound to this authenticated order.
 * Env: META_PIXEL_ID, META_CAPI_ACCESS_TOKEN, optional META_TEST_EVENT_CODE and META_GRAPH_VERSION.
 */
export async function POST(request: NextRequest) {
  const pixel = process.env.META_PIXEL_ID ?? '', token = process.env.META_CAPI_ACCESS_TOKEN ?? '';
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403 });
  const marketing = parseConsent(request.cookies.get(CONSENT_COOKIE)?.value)?.marketing === true;
  if (!pixel || !token || !marketing) return new NextResponse(null, { status: 204 });
  const text = await request.text();
  if (text.length > 4000) return new NextResponse(null, { status: 413 });
  let input: { eventId?: unknown; fbp?: unknown; fbc?: unknown; url?: unknown };
  try { input = JSON.parse(text); } catch { return new NextResponse(null, { status: 400 }); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return new NextResponse(null, { status: 400 });
  const cookie = request.cookies.get(ORDER_COOKIE)?.value;
  const order = await orderAction(cookie, 'view').catch(() => null);
  if (!order || order.test || !COUNTED.has(order.outcome) || input.eventId !== `purchase-${order.number}`) return new NextResponse(null, { status: 204 });
  const user: Record<string, unknown> = { client_user_agent: request.headers.get('user-agent') ?? '' };
  const hashes = await orderIdentity(cookie, order, 'meta', marketing);
  for (const field of ['em','ph','fn','ln','country'] as const) { const value = hashes?.[field]; if (value) user[field] = [value]; }
  const ip = clientAddress(request.headers);
  if (ip) user.client_ip_address = ip;
  if (typeof input.fbp === 'string' && /^fb\.\d\.\d+\.\d+$/.test(input.fbp)) user.fbp = input.fbp;
  if (typeof input.fbc === 'string' && /^fb\.\d\.\d+\.[\w-]{1,500}$/.test(input.fbc)) user.fbc = input.fbc;
  const url = typeof input.url === 'string' && input.url.startsWith(request.nextUrl.origin) ? input.url.slice(0, 500) : request.nextUrl.origin;
  const body = {
    data: [{ event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: input.eventId, action_source: 'website', event_source_url: url,
      user_data: user, custom_data: { currency: order.currency, value: order.total / 100, order_id: order.number } }],
    ...(process.env.META_TEST_EVENT_CODE ? { test_event_code: process.env.META_TEST_EVENT_CODE } : {}),
  };
  const version = /^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION ?? '') ? process.env.META_GRAPH_VERSION : 'v23.0';
  after(async () => {
    try {
      const reply = await fetch(`https://graph.facebook.com/${version}/${pixel}/events?access_token=${encodeURIComponent(token)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
      if (!reply.ok) console.error(`Meta Conversions API: HTTP ${reply.status} for order ${order.number}`);
    } catch { console.error(`Meta Conversions API: request failed for order ${order.number}`); }
  });
  return new NextResponse(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}
