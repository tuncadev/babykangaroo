'use client';
import { classifySource, nonBlankMarker, validSource, type VisitSource } from './traffic-sources';
// Browser side of the anonymous popularity tracking (server side: lib/tracking-server.ts).
// sessionStorage only remembers, per tab, what was already counted; nothing leaves the browser except the event.

const SEARCH_PICK = 'bk-search-pick';

function session(action: (storage: Storage) => string | null | void) {
  try { return action(window.sessionStorage) ?? null; } catch { return null; }
}

export function track(event: Record<string, unknown>) {
  try {
    const body = JSON.stringify(event);
    if (!navigator.sendBeacon?.('/api/track', new Blob([body], { type: 'application/json' })))
      void fetch('/api/track', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
  } catch {}
}

/** Remember that the next product page was opened from search (suggestion or search results). */
export function markSearchPick(path: string) { session((storage) => storage.setItem(SEARCH_PICK, path)); }

// The page the tab was loaded on; client-side navigation does not create new navigation entries.
function landingPage() {
  try {
    const entry = performance.getEntriesByType('navigation')[0];
    return entry ? new URL(entry.name).pathname === location.pathname : false;
  } catch { return false; }
}

/** One view per product per tab. Direct = the tab was opened on this product from outside the shop (or no referrer). */
export function trackProductView(product: number) {
  if (session((storage) => storage.getItem(`bk-viewed-${product}`))) return;
  session((storage) => storage.setItem(`bk-viewed-${product}`, '1'));
  const fromSearch = session((storage) => storage.getItem(SEARCH_PICK)) === location.pathname;
  if (fromSearch) session((storage) => storage.removeItem(SEARCH_PICK));
  let external = true;
  try { external = !document.referrer || new URL(document.referrer).host !== location.host; } catch {}
  track({ type: 'view', product, source: fromSearch ? 'search' : landingPage() && external ? 'direct' : 'internal' });
}

const SOURCE = 'bk-source';

/** Classify the arrival from data already available to the browser, without waiting for analytics. */
function arrivalSource(): VisitSource | null {
  try {
    return classifySource({ url: location.href, referrer: document.referrer, agent: navigator.userAgent });
  } catch { return null; }
}

// Keep the landing path and campaign markers, not product options or unrelated query parameters.
function taggedArrival(href: string): string | null {
  try {
    const url = new URL(href);
    const tags = new Set<string>();
    url.searchParams.forEach((_value, key) => {
      if (/^(utm_[a-z]+|gclid|gbraid|wbraid|fbclid|srsltid)$/.test(key) && nonBlankMarker(url.searchParams, key) !== null) tags.add(key);
    });
    if (!tags.size) return null;
    const query = new URLSearchParams();
    for (const tag of [...tags].sort()) query.set(tag, nonBlankMarker(url.searchParams, tag)!);
    return `${url.origin}${url.pathname}?${query}`;
  } catch { return null; }
}

function previousTaggedArrival(): string | null {
  const stored = session((storage) => storage.getItem(`${SOURCE}-url`));
  // The previous release stored the whole URL. Normalize it before comparing open tabs.
  return stored ? taggedArrival(stored) : null;
}

/** Report the first arrival per tab or a changed tagged landing. The response never changes cart attribution. */
export function trackVisit() {
  const tagged = taggedArrival(location.href);
  if (!tagged && session((storage) => storage.getItem(SOURCE))) return;
  if (tagged && previousTaggedArrival() === tagged) return;
  if (tagged) session((storage) => storage.setItem(`${SOURCE}-url`, tagged));

  // {} marks an internal or payment return as checked without assigning it a source.
  session((storage) => storage.setItem(SOURCE, JSON.stringify(arrivalSource() ?? {})));
  void fetch('/api/visit', { method: 'POST', body: JSON.stringify({ referrer: document.referrer, url: location.href }), headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
}

/** The tab’s source for an add-to-cart, including a click before the analytics effect runs. */
export function visitSource(): VisitSource | null {
  const tagged = taggedArrival(location.href);
  if (tagged && previousTaggedArrival() !== tagged) return arrivalSource();
  const stored = session((storage) => storage.getItem(SOURCE));
  if (!stored) return arrivalSource();
  try {
    // Old open tabs may still have {} from a tagged visit that failed before this change.
    return validSource(JSON.parse(stored)) ?? (tagged ? arrivalSource() : null);
  } catch { return tagged ? arrivalSource() : null; }
}

/** Random ID for this tab only (sessionStorage, not a cookie): lets «live» count open tabs without identifying anyone. */
export function liveTab() {
  const existing = session((storage) => storage.getItem('bk-live-tab'));
  if (existing) return existing;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => (byte % 36).toString(36)).join('');
  session((storage) => storage.setItem('bk-live-tab', id));
  return id;
}
