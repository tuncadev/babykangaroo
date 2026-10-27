import { NextRequest } from 'next/server';
import { exchangeEmailToken } from '@/lib/email-order';
import { ORDER_COOKIE, orderCookieOptions } from '@/lib/checkout-server';
import { redirectToPath } from '@/lib/local-redirect';
import { secureCookie } from '@/lib/secure-cookie';

/** Opening the email link grants a read-only view. It never starts a payment or changes an order. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token') ?? '';
  let reference: string | undefined;
  let unavailable = false;
  if (/^\d{1,12}\.\d{10}\.[a-f0-9]{64}$/.test(token)) {
    try { reference = (await exchangeEmailToken(token))?.reference; } catch { unavailable = true; }
  }
  const response = redirectToPath(reference ? '/order' : `/order?link=${unavailable ? 'unavailable' : 'expired'}`);
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  if (reference) response.cookies.set(ORDER_COOKIE, reference, orderCookieOptions(secureCookie(request)));
  return response;
}
