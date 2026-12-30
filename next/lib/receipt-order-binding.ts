/** Isolated OZG-226 candidate, not wired to Next.js. Mirrors exact PR95 OrderResult wire keys. */
import { readAnalyticsReceipt, type AnalyticsReceipt } from './analytics-receipt.ts';

export type OrderView = {
  id: number; number: string; outcome: 'paid' | 'pending' | 'failed' | 'accepted' | 'bank'; status: string;
  total: number; currency: string; method: string; methodTitle: string; test: boolean; online: boolean; installments: boolean;
  bankAccounts: { recipient: string; iban: string; taxId: string; bank: string; mfo: string }[]; redirect: string | null;
  analyticsReceipt?: AnalyticsReceipt;
};

const keys = ['id','number','outcome','status','total','currency','method','methodTitle','test','online','installments','bankAccounts','redirect'] as const;

/** The existing checkout-server cookie contract, with positive numeric ID. Key stays server-side. */
export function orderCookieId(cookie: string | undefined): number | null {
  const match = /^(\d{1,12})\.(wc_order_[A-Za-z0-9]{6,40})$/.exec(cookie ?? '');
  const id = match ? Number(match[1]) : 0;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** Strict order binding before optional receipt projection. Invalid receipt never changes the original UI fields. */
export function bindOrderResult(raw: unknown, id: number | null): OrderView | null {
  if (id === null || !Number.isSafeInteger(id) || id < 1 || raw === null || typeof raw !== 'object' ||
      Array.isArray(raw) || Object.getPrototypeOf(raw) !== Object.prototype) return null;
  const input = raw as Record<string, unknown>;
  if (input.id !== id) return null;
  // Preserve the exact existing wire fields; never copy unknown top-level data to the browser.
  const ui = Object.fromEntries(keys.map(key => [key, input[key]])) as Omit<OrderView,'analyticsReceipt'>;
  const receipt = readAnalyticsReceipt(input.analyticsReceipt, { total: ui.total, currency: ui.currency });
  return receipt ? { ...ui, analyticsReceipt: receipt } : ui;
}
