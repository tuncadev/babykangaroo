'use client';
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

/**
 * Once per tab: report where the visitor came from (referrer, UTM tags) and keep the server's answer in this tab, so
 * an add-to-cart can carry it to the order. Nothing about the person is sent or stored.
 */
export function trackVisit() {
  // A tagged link (UTM or ad click ID) is a new arrival even in a tab that already has a source, e.g. a tile on /ig.
  let tagged = false;
  try { tagged = /[?&](utm_[a-z]+|gclid|gbraid|wbraid|fbclid)=/.test(location.search); } catch {}
  if (!tagged && session((storage) => storage.getItem(SOURCE))) return;
  if (tagged && session((storage) => storage.getItem(`${SOURCE}-url`)) === location.href) return;
  if (tagged) session((storage) => storage.setItem(`${SOURCE}-url`, location.href));
  session((storage) => storage.setItem(SOURCE, '{}'));
  void fetch('/api/visit', { method: 'POST', body: JSON.stringify({ referrer: document.referrer, url: location.href }), headers: { 'Content-Type': 'application/json' }, keepalive: true })
    .then((response) => (response.ok ? response.json() : null))
    .then((source) => { if (source?.group) session((storage) => storage.setItem(SOURCE, JSON.stringify(source))); })
    .catch(() => {});
}

/** The source of this tab's visit, sent along with an add-to-cart (null when unknown or internal). */
export function visitSource(): Record<string, string> | null {
  try {
    const value = JSON.parse(session((storage) => storage.getItem(SOURCE)) || 'null');
    return value?.group ? value : null;
  } catch { return null; }
}

/** Random ID for this tab only (sessionStorage, not a cookie): lets «live» count open tabs without identifying anyone. */
export function liveTab() {
  const existing = session((storage) => storage.getItem('bk-live-tab'));
  if (existing) return existing;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => (byte % 36).toString(36)).join('');
  session((storage) => storage.setItem('bk-live-tab', id));
  return id;
}
