import { NextResponse } from 'next/server';

/**
 * 303 to a storefront path with a relative Location. Behind the production proxy request.url is the
 * internal address (localhost:3000), so an absolute URL built from it sends customers there.
 */
export function redirectToPath(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });
}
