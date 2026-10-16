import { NextRequest, NextResponse, after } from 'next/server';
import { recordEvents } from '@/lib/tracking-server';
import { validSource } from '@/lib/traffic-sources';
import { CART_COOKIE, CartError, cartView, storeRequest } from '@/lib/cart-server';
import { secureCookie } from '@/lib/secure-cookie';
const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' };
function reply(request: NextRequest, result: Awaited<ReturnType<typeof storeRequest>>) {
  const response = NextResponse.json(cartView(result.data), { headers });
  if (result.token) response.cookies.set(CART_COOKIE, result.token, { httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/', maxAge: 172800 });
  return response;
}
function failure(error: unknown) {
  const response = NextResponse.json({ error: error instanceof CartError ? error.message : 'Не вдалося зв’язатися з магазином. Оновіть кошик перед повторною спробою.' }, { status: error instanceof CartError ? error.status : 502, headers });
  if (error instanceof CartError && error.status === 401) response.cookies.delete(CART_COOKIE);
  return response;
}
export async function GET(request: NextRequest) {
  try { return reply(request, await storeRequest('', request.cookies.get(CART_COOKIE)?.value)); } catch (error) { return failure(error); }
}
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin');
  let sameOrigin = false;
  try { sameOrigin = !!origin && new URL(origin).host === request.headers.get('host'); } catch {}
  if (!sameOrigin || request.headers.get('sec-fetch-site') === 'cross-site') return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const text = await request.text();
    if (text.length > 16000) throw new CartError(413, 'Запит завеликий.');
    let input: Record<string, any>;
    try { input = JSON.parse(text); } catch { throw new CartError(400, 'Некоректний запит.'); }
    if (!input || typeof input !== 'object') throw new CartError(400, 'Некоректний запит.');
    const quantityValid = Number.isSafeInteger(input.quantity) && input.quantity > 0 && input.quantity <= 9999;
    let path: string, body: unknown, method = 'POST';
    // Where this shopper's visit came from (classified by /api/visit); WooCommerce keeps it on the cart for the order.
    const source = input.action === 'add' ? validSource(input.source) : null;
    switch (input.action) {
      case 'add':
        if (!Number.isSafeInteger(input.id) || input.id < 1 || !quantityValid || !Array.isArray(input.variation) || input.variation.length > 30 || input.variation.some((v: any) => typeof v?.attribute !== 'string' || typeof v?.value !== 'string' || v.attribute.length > 200 || v.value.length > 500)) throw new CartError(400, 'Оберіть товар, параметри та кількість.');
        if (input.addons !== undefined && (!Array.isArray(input.addons) || input.addons.length > 20 || input.addons.some((a: any) => typeof a !== 'string' || !/^[a-z0-9%_-]{1,200}$/i.test(a)))) throw new CartError(400, 'Некоректні додаткові опції.');
        // Only add-on IDs are sent; WooCommerce prices them from the product's own data.
        path = '/add-item'; body = { id: input.id, quantity: input.quantity, variation: input.variation.map((v: any) => ({ attribute: v.attribute, value: v.value })), ...(input.addons?.length ? { bk_addons: input.addons } : {}), ...(source ? { bk_source: source } : {}) }; break;
      case 'update': case 'remove':
        if (typeof input.key !== 'string' || !/^[a-f0-9]{32}$/.test(input.key) || (input.action === 'update' && !quantityValid)) throw new CartError(400, 'Некоректний рядок кошика.');
        path = input.action === 'update' ? '/update-item' : '/remove-item'; body = { key: input.key, ...(input.action === 'update' ? { quantity: input.quantity } : {}) }; break;
      case 'clear': path = '/items'; method = 'DELETE'; break;
      default: throw new CartError(400, 'Невідома дія.');
    }
    let token = request.cookies.get(CART_COOKIE)?.value;
    if (!token) token = (await storeRequest('')).token;
    if (!token) throw new CartError(502, 'Не вдалося відкрити кошик.');
    let result = await storeRequest(path, token, method, body);
    if (input.action === 'clear') result = await storeRequest('', result.token);
    if (input.action === 'add') after(() => recordEvents(request, [{ type: 'cart', product: input.id, ...(source ?? {}) }]));
    return reply(request, result);
  } catch (error) { return failure(error); }
}
