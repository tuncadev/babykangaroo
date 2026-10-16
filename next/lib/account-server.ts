import 'server-only';
import { createHmac } from 'node:crypto';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import type { AccountAddress, AccountOrderDetail, Customer, OrderSummary } from './account-types';
import { publicMedia } from './media';

/**
 * Customer accounts live in WordPress (mu-plugin babykangaroo-accounts). The browser only holds the session
 * "<user id>.<token>" in this HttpOnly cookie; every account request goes server-to-server, signed with the
 * shared preview secret, so the endpoints cannot be called from outside.
 */
export const ACCOUNT_COOKIE = 'bk_session';

/** expires = 0 keeps the cookie for the browser session only ("Запам’ятати мене" unticked). */
export const accountCookieOptions = (secure: boolean, expires: number) => ({
  httpOnly: true, secure, sameSite: 'lax' as const, path: '/',
  ...(expires > 0 ? { expires: new Date(expires * 1000) } : {}),
});

export class AccountError extends Error { constructor(public status: number, message: string, public code = '') { super(message); } }

export type SignedIn = { session: string; expires: number; customer: Customer };

export async function accountRequest<T>(route: string, payload: Record<string, unknown>): Promise<T> {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret) throw new AccountError(503, 'Кабінет тимчасово недоступний.');
  const body = JSON.stringify(payload);
  const time = String(Math.floor(Date.now() / 1000));
  let response: Response;
  try {
    response = await fetch(wordpressRestUrl(`/babykangaroo/v1/account/${route}`), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: wordpressHeaders({
        'Content-Type': 'application/json', 'X-BabyKangaroo-Time': time,
        'X-BabyKangaroo-Signature': createHmac('sha256', secret).update(`${time}.${body}`).digest('hex'),
      }),
    });
  } catch {
    throw new AccountError(503, 'Кабінет тимчасово недоступний. Спробуйте трохи згодом.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new AccountError(response.status, typeof data.message === 'string' ? data.message : 'Не вдалося виконати запит. Спробуйте ще раз.', data.code ?? '');
  return data as T;
}

/** The signed-in customer for this request, or null when signed out or the session has expired. */
export const currentCustomer = cache(async (): Promise<Customer | null> => {
  const session = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  if (!session) return null;
  try {
    return (await accountRequest<{ customer: Customer }>('me', { session })).customer;
  } catch (error) {
    if (error instanceof AccountError && error.status === 401) return null;
    throw error;
  }
});

/** Account pages: the signed-in customer, or a redirect to sign-in that brings the shopper back afterwards. */
export async function requireCustomer(path: string): Promise<Customer> {
  const customer = await currentCustomer();
  if (!customer) redirect(`/account/login?next=${encodeURIComponent(path)}`);
  return customer;
}

/** Where to go after signing in: only account pages, never another site. */
export const safeNext = (value: unknown) => (typeof value === 'string' && /^\/account(\/[\w\-/]*)?$/.test(value) ? value : '/account');

/** The signed-in customer's latest orders, their total count and how many are on the way. */
export async function customerOrders(limit = 10): Promise<OrderSummary> {
  const session = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  if (!session) return { orders: [], total: 0, inTransit: 0 };
  const data = await accountRequest<OrderSummary>('orders', { session, limit });
  return { ...data, orders: data.orders.map((order) => ({ ...order, items: order.items.map((item) => ({ ...item, image: publicMedia(item.image) })) })) };
}

/** Attaches an order just placed in this browser to the signed-in customer; best effort, never blocks checkout. */
export async function claimOrder(session: string | undefined, order: number, key: string) {
  if (!session) return;
  await accountRequest('orders/claim', { session, order, key }).catch(() => undefined);
}

/** One of the customer's orders with totals, or null when it is not theirs or does not exist. */
export async function customerOrder(number: string): Promise<AccountOrderDetail | null> {
  const session = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  if (!session || !/^\d{1,12}$/.test(number)) return null;
  try {
    const { order } = await accountRequest<{ order: AccountOrderDetail }>('orders/detail', { session, number });
    return { ...order, items: order.items.map((item) => ({ ...item, image: publicMedia(item.image) })) };
  } catch (error) {
    if (error instanceof AccountError && (error.status === 404 || error.status === 401)) return null;
    throw error;
  }
}

/** The customer's saved addresses, default first. */
export async function customerAddresses(): Promise<AccountAddress[]> {
  const session = (await cookies()).get(ACCOUNT_COOKIE)?.value;
  if (!session) return [];
  return (await accountRequest<{ addresses: AccountAddress[] }>('addresses', { session })).addresses;
}
