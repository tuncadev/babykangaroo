import { NextRequest, NextResponse } from 'next/server';
import { ORDER_COOKIE, orderAction } from '@/lib/checkout-server';
import { sameOrigin } from '@/lib/same-origin';
import { redirectToPath } from '@/lib/local-redirect';
/** "Спробувати ще раз" on the result page: a new payment attempt for the same order (no duplicate order). */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403 });
  const form = await request.formData().catch(() => null);
  let target = form?.get('returnTo') === 'order' ? '/order?retry=failed' : '/checkout/result?retry=failed';
  try {
    const order = await orderAction(request.cookies.get(ORDER_COOKIE)?.value, 'pay');
    if (order?.redirect && /^https:\/\//.test(order.redirect)) target = order.redirect;
  } catch { /* the result page explains that the retry did not start */ }
  return redirectToPath(target);
}
