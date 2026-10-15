import type { NextRequest } from 'next/server';

/**
 * Whether cookies get the Secure flag. Production is always HTTPS, but behind its proxy request.nextUrl
 * reports http, so the protocol alone would leave cookies unsecured there.
 */
export function secureCookie(request: NextRequest) {
  return process.env.NODE_ENV === 'production' || request.headers.get('x-forwarded-proto') === 'https' || request.nextUrl.protocol === 'https:';
}
