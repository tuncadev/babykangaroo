import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_COOKIE, AccountError, accountRequest } from '@/lib/account-server';
import { addCartLines, setCartCookie, type CartLine } from '@/lib/account-cart';
import { CartError } from '@/lib/cart-server';
import { sameOrigin } from '@/lib/same-origin';
const headers = { 'Cache-Control': 'private, no-store' };

/** «Усе до кошика»: favourites with a ready choice go to the cart; the rest are named for the shopper. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
    if (!session) throw new AccountError(401, 'Увійдіть до кабінету.');
    const { lines } = await accountRequest<{ lines: CartLine[] }>('wishlist/cart', { session });
    const { token, added, skipped, needsChoice } = await addCartLines(request, lines);
    const response = NextResponse.json({ added, skipped, needsChoice }, { headers });
    setCartCookie(request, response, token);
    return response;
  } catch (error) {
    const known = error instanceof AccountError || error instanceof CartError;
    return NextResponse.json({ error: known ? (error as Error).message : 'Не вдалося додати обране до кошика.' }, { status: known ? (error as AccountError).status : 502, headers });
  }
}
