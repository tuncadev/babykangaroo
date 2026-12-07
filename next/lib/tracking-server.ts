import 'server-only';
import { createHmac } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import { PREVIEW_COOKIE, validPreview } from './preview';
import type { VisitSource } from './traffic-sources';

// Anonymous popularity events, sent to the WordPress insights plugin. Nothing identifies the visitor:
// the IP is passed only so WordPress can apply its excluded-IP list, and it is never stored.
export type TrackEvent =
  | { type: 'view'; product: number; source: 'direct' | 'search' | 'internal' }
  | ({ type: 'cart'; product: number } & Partial<VisitSource>)
  | ({ type: 'visit' } & VisitSource)
  | { type: 'search' | 'search_click'; query: string; results: number }
  | { type: 'live'; tab: string; path: string };

// Bots, crawlers, link previews, AI agents and scripts are not counted here; known bots are counted separately by proxy.ts.
const BOTS = /bot\b|bot\/|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|headless|lighthouse|pagespeed|gptbot|chatgpt|oai-searchbot|claude|anthropic|perplexity|bytespider|ccbot|google-extended|amazonbot|applebot|petalbot|yandex|ahrefs|semrush|mj12|dotbot|python|curl|wget|httpclient|go-http|node-fetch|axios|scrapy|playwright|puppeteer|selenium/i;

export function countable(request: NextRequest) {
  const agent = request.headers.get('user-agent') ?? '';
  return agent.length > 0 && !BOTS.test(agent) && !validPreview(request.cookies.get(PREVIEW_COOKIE)?.value);
}

export function clientIp(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip')?.trim() || '';
}

/** Fire-and-forget: tracking never delays or breaks a storefront response. */
export async function recordEvents(request: NextRequest, events: TrackEvent[]) {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret || !events.length || !countable(request)) return;
  const body = JSON.stringify({ ip: clientIp(request), events });
  const funnel = events.some(({ type }) => type === 'visit' || type === 'cart');
  // Only a fixed reason and optional HTTP status are logged; no event payload, customer data or identifiers.
  const warn = (reason: string, status?: number) => {
    if (funnel) console.warn('[bk-insights] funnel delivery', reason, status ?? '');
  };
  try {
    const response = await fetch(wordpressRestUrl('/babykangaroo/v1/track'), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(3000),
      headers: wordpressHeaders({ 'Content-Type': 'application/json', 'X-BabyKangaroo-Signature': createHmac('sha256', secret).update(body).digest('hex') }),
    });
    if (!funnel) return;
    if (!response.ok) { warn('upstream-http', response.status); return; }
    const ack = await response.json().catch(() => null);
    if (ack?.skipped === true && ack.recorded === 0) return;
    if (!Number.isInteger(ack?.recorded)) warn('invalid-acknowledgment');
    else if (ack.recorded !== events.length) warn('not-fully-recorded');
  } catch {
    warn('upstream-unavailable');
    // The outcome can be ambiguous after a timeout. A blind retry could double-count the event.
  }
}
