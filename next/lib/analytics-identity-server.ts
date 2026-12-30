import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import { orderCookieId } from './receipt-order-binding';
import { readIdentity, type IdentityHashes, type IdentityLane } from './analytics-identity';

export async function orderIdentity(cookie: string | undefined, order: { id: number; number: string }, lane: IdentityLane, marketing: boolean): Promise<IdentityHashes | null> {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret || marketing !== true || orderCookieId(cookie) !== order.id) return null;
  const key = cookie!.split('.')[1], eventId = 'purchase-' + order.number;
  const body = JSON.stringify({ id: order.id, key, eventId, lane, marketing: true, nonce: randomBytes(16).toString('hex') });
  const time = String(Math.floor(Date.now() / 1000));
  try {
    const url = wordpressRestUrl('/babykangaroo/v1/payments/analytics-identity');
    // Signed order keys are only sent over HTTPS or a literal loopback test/local server.
    // Do not follow redirects (even same-host): a redirect could forward the signed body/headers.
    const loopback = url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))) return null;
    const response = await fetch(url, {
      method: 'POST', body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(1800),
      headers: wordpressHeaders({ 'Content-Type':'application/json', 'X-BabyKangaroo-Time': time,
        'X-BabyKangaroo-Signature': createHmac('sha256', secret).update('analytics-identity.v1.' + time + '.' + body).digest('hex') }),
    });
    return response.ok ? readIdentity(await response.json(), order.id, eventId, lane) : null;
  } catch { return null; }
}
