import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_COOKIE, AccountError, accountRequest } from '@/lib/account-server';
import { CART_COOKIE, CartError, storeRequest } from '@/lib/cart-server';
import { sameOrigin } from '@/lib/same-origin';
import { secureCookie } from '@/lib/secure-cookie';
const headers = { 'Cache-Control': 'private, no-store' };
type Line = { id: number; name: string; quantity: number; variation: { attribute: string; value: string }[]; addons: string[]; available: boolean };

/**
 * «Повторити»: adds the order's products again (same variation and add-ons, today's prices) to the
 * visitor's cart. Lines that are no longer sold, or that WooCommerce refuses, are reported back by name.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
    if (!session) throw new AccountError(401, 'Увійдіть до кабінету.');
    const input = await request.json().catch(() => ({}));
    const number = typeof input?.number === 'string' && /^\d{1,12}$/.test(input.number) ? input.number : '';
    if (!number) throw new AccountError(400, 'Замовлення не знайдено.');
    const { lines } = await accountRequest<{ lines: Line[] }>('orders/reorder', { session, number });
    let token = request.cookies.get(CART_COOKIE)?.value || (await storeRequest('')).token;
    if (!token) throw new CartError(502, 'Не вдалося відкрити кошик.');
    const skipped: string[] = [];
    let added = 0;
    for (const line of lines.slice(0, 30)) {
      if (!line.available || line.id < 1) { skipped.push(line.name); continue; }
      try {
        const result = await storeRequest('/add-item', token, 'POST', { id: line.id, quantity: line.quantity, variation: line.variation, ...(line.addons.length ? { bk_addons: line.addons } : {}) });
        token = result.token ?? token;
        added += 1;
      } catch (error) {
        if (error instanceof CartError && error.status === 401) throw error;
        skipped.push(line.name);
      }
    }
    const response = NextResponse.json({ added, skipped }, { headers });
    response.cookies.set(CART_COOKIE, token, { httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/', maxAge: 172800 });
    return response;
  } catch (error) {
    const known = error instanceof AccountError || error instanceof CartError;
    return NextResponse.json({ error: known ? (error as Error).message : 'Не вдалося додати товари до кошика.' }, { status: known ? (error as AccountError).status : 502, headers });
  }
}
