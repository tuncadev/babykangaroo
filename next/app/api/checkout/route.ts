import { NextRequest, NextResponse } from 'next/server';
import { CART_COOKIE, CartError } from '@/lib/cart-server';
import { ORDER_COOKIE, orderCookieOptions, paymentMethods, placeOrder } from '@/lib/checkout-server';
import { invalidFields, readDetails } from '@/lib/checkout-types';
import { ACCOUNT_COOKIE, claimOrder } from '@/lib/account-server';
import { sameOrigin } from '@/lib/same-origin';
import { secureCookie } from '@/lib/secure-cookie';
const headers = { 'Cache-Control': 'private, no-store' };
/** Places the order from the cart and tells the page where to go: the payment page, or the order result. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const text = await request.text();
    if (text.length > 16000) throw new CartError(413, 'Запит завеликий.');
    let input: Record<string, unknown>;
    try { input = JSON.parse(text); } catch { throw new CartError(400, 'Некоректний запит.'); }
    const details = readDetails(input?.details);
    if (invalidFields(details).length) throw new CartError(400, 'Перевірте контактні дані та адресу доставки.');
    if (input.terms !== true) throw new CartError(400, 'Підтвердьте згоду з умовами магазину.');
    const method = (await paymentMethods()).find((item) => item.id === input.paymentMethod);
    if (!method) throw new CartError(400, 'Оберіть доступний спосіб оплати.');
    const token = request.cookies.get(CART_COOKIE)?.value;
    if (!token) throw new CartError(409, 'Кошик порожній або застарів. Оновіть сторінку кошика.');
    const parts = method.kind === 'parts' ? Number(input.parts) : 0;
    if (method.kind === 'parts' && !method.parts?.includes(parts)) throw new CartError(400, 'Оберіть кількість платежів.');
    const order = await placeOrder(token, details, method.id, parts);
    // Signed-in shoppers find the order in their account.
    await claimOrder(request.cookies.get(ACCOUNT_COOKIE)?.value, order.order, order.key);
    const online = method.kind === 'online' || method.kind === 'parts';
    if (online && !/^https:\/\//.test(order.redirect)) throw new CartError(502, 'Платіжний сервіс не відповів. Спробуйте ще раз.');
    const response = NextResponse.json({ redirect: online ? order.redirect : '/checkout/result' }, { headers });
    response.cookies.set(ORDER_COOKIE, `${order.order}.${order.key}`, orderCookieOptions(secureCookie(request)));
    return response;
  } catch (error) {
    return NextResponse.json({ error: error instanceof CartError ? error.message : 'Не вдалося оформити замовлення. Спробуйте ще раз.' }, { status: error instanceof CartError ? error.status : 502, headers });
  }
}
