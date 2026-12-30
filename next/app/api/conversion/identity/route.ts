import { NextRequest, NextResponse } from 'next/server';
import { sameOrigin } from '@/lib/same-origin';
import { CONSENT_COOKIE, parseConsent } from '@/lib/consent';
import { ORDER_COOKIE, orderAction } from '@/lib/checkout-server';
import { orderIdentity } from '@/lib/analytics-identity-server';

const headers = { 'Cache-Control': 'private, no-store' };
const COUNTED = new Set(['paid','accepted','bank']);

/** Google matching only: no raw contact, no key, no cached or persistent browser identity. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status:403, headers });
  if (!parseConsent(request.cookies.get(CONSENT_COOKIE)?.value)?.marketing) return new NextResponse(null, { status:204, headers });
  let input: { id?: unknown; eventId?: unknown };
  try {
    const text = await request.text();
    if (text.length > 500) return new NextResponse(null, { status:413, headers });
    input = JSON.parse(text);
  } catch { return new NextResponse(null, { status:400, headers }); }
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Number.isSafeInteger(input.id) || typeof input.eventId !== 'string')
    return new NextResponse(null, { status:400, headers });
  const cookie = request.cookies.get(ORDER_COOKIE)?.value;
  const order = await orderAction(cookie, 'view').catch(() => null);
  if (!order || order.test || !COUNTED.has(order.outcome) || input.id !== order.id || input.eventId !== 'purchase-'+order.number)
    return new NextResponse(null, { status:204, headers });
  const hashes = await orderIdentity(cookie, order, 'google', true);
  return hashes ? NextResponse.json({ id:order.id, eventId:input.eventId, lane:'google', hashes }, { headers })
    : new NextResponse(null, { status:204, headers });
}
