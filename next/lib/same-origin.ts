import type { NextRequest } from 'next/server';

/** Browser writes (cart, checkout) must come from the storefront's own pages. */
export function sameOrigin(request: NextRequest) {
  const origin = request.headers.get('origin');
  try { return !!origin && new URL(origin).host === request.headers.get('host') && request.headers.get('sec-fetch-site') !== 'cross-site'; } catch { return false; }
}
