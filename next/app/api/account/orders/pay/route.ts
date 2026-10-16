import { NextRequest } from 'next/server';
import { ACCOUNT_COOKIE, accountRequest } from '@/lib/account-server';
import { ORDER_COOKIE, orderAction, orderCookieOptions } from '@/lib/checkout-server';
import { redirectToPath } from '@/lib/local-redirect';
import { sameOrigin } from '@/lib/same-origin';
import { secureCookie } from '@/lib/secure-cookie';

/**
 * «Оплатити замовлення» in the account (a plain form POST): starts a new payment attempt for the customer's
 * own unpaid online order and sends them to the provider; the provider returns them to /checkout/result.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const number = String(form?.get('number') ?? '');
  const back = /^\d{1,12}$/.test(number) ? `/account/orders/${number}` : '/account/orders';
  const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
  if (!sameOrigin(request) || !session || back === '/account/orders') return redirectToPath(back);
  try {
    const { reference } = await accountRequest<{ reference: string }>('orders/pay', { session, number });
    const order = await orderAction(reference, 'pay');
    if (order?.redirect && /^https:\/\//.test(order.redirect)) {
      const response = redirectToPath(order.redirect);
      response.cookies.set(ORDER_COOKIE, reference, orderCookieOptions(secureCookie(request)));
      return response;
    }
  } catch { /* the order page explains that the payment did not start */ }
  return redirectToPath(`${back}?pay=failed`);
}
