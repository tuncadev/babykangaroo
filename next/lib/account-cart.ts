import 'server-only';
import type { NextRequest, NextResponse } from 'next/server';
import { CART_COOKIE, CartError, storeRequest } from './cart-server';
import { secureCookie } from './secure-cookie';

/** A product line to put in the cart, prepared by WordPress (reorder, «Усе до кошика»). */
export type CartLine = { id: number; name: string; quantity: number; variation: { attribute: string; value: string }[]; addons: string[]; available: boolean; needsChoice?: boolean };

/**
 * Adds prepared lines to the visitor's cart one by one. Unavailable lines, lines that need a size or colour
 * choice and lines WooCommerce refuses are reported back by name instead of failing the whole request.
 */
export async function addCartLines(request: NextRequest, lines: CartLine[]) {
  let token = request.cookies.get(CART_COOKIE)?.value || (await storeRequest('')).token;
  if (!token) throw new CartError(502, 'Не вдалося відкрити кошик.');
  const skipped: string[] = [], needsChoice: string[] = [];
  let added = 0;
  for (const line of lines.slice(0, 50)) {
    if (line.needsChoice) { needsChoice.push(line.name); continue; }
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
  return { token, added, skipped, needsChoice };
}

/** Same cookie as /api/cart. */
export function setCartCookie(request: NextRequest, response: NextResponse, token: string) {
  response.cookies.set(CART_COOKIE, token, { httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/', maxAge: 172800 });
}
