import 'server-only';
import { createHmac } from 'node:crypto';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import type { AccountOrderDetail } from './account-types';
import { publicMedia } from './media';

/** Signed server-only relay; tokens and order keys never enter client component props. */
async function request<T>(action: 'access' | 'view', values: object): Promise<T | null> {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret) return null;
  const body = JSON.stringify(values);
  const time = String(Math.floor(Date.now() / 1000));
  const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');
  const response = await fetch(wordpressRestUrl(`/babykangaroo/v1/order-emails/${action}`), {
    method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: wordpressHeaders({ 'Content-Type': 'application/json', 'X-BabyKangaroo-Time': time, 'X-BabyKangaroo-Signature': signature }),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Order email access unavailable');
  return response.json() as Promise<T>;
}

export const exchangeEmailToken = (token: string) => request<{ reference: string }>('access', { token });
export async function emailOrder(reference: string | undefined) {
  const match = /^(\d{1,12})\.(wc_order_[A-Za-z0-9]{6,40})$/.exec(reference ?? '');
  const order = match ? await request<AccountOrderDetail>('view', { order: Number(match[1]), key: match[2] }) : null;
  return order ? { ...order, items: order.items.map((item) => ({ ...item, image: publicMedia(item.image) })) } : null;
}
