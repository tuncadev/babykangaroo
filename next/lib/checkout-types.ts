import type { AnalyticsReceipt } from './analytics-receipt';
import { validPhone } from './phone-countries';
/** Checkout data shared by the checkout pages (browser) and /api/checkout (server). */
export type CheckoutDetails = {
  firstName: string; lastName: string; phone: string; email: string;
  delivery: 'branch' | 'courier';
  /** City and branch names as shown; cityRef/branchRef are Nova Poshta directory refs chosen from the lists. */
  city: string; cityRef: string; branch: string; branchRef: string; street: string; building: string; apartment: string;
  note: string;
};
/** parts: «Покупка частинами» — the buyer picks the number of payments (parts) and approves in the monobank app. */
export type PaymentMethod = { id: string; title: string; description: string; kind: 'online' | 'parts' | 'receipt' | 'bank' | 'other'; test: boolean; parts?: number[] };
/** Bank details from WooCommerce → Settings → Payments → Direct bank transfer. */
export type BankAccount = { recipient: string; iban: string; taxId: string; bank: string; mfo: string };
/** paid/pending/failed: online payments (paid also for a confirmed transfer); bank: waiting for a bank transfer; accepted: other offline methods (cash on delivery). */
export type OrderResult = {
  id: number; number: string; outcome: 'paid' | 'pending' | 'failed' | 'accepted' | 'bank'; status: string;
  total: number; currency: string; method: string; methodTitle: string; test: boolean; online: boolean; installments: boolean;
  bankAccounts: BankAccount[]; redirect: string | null;
  analyticsReceipt?: AnalyticsReceipt;
};

export const emptyDetails: CheckoutDetails = { firstName: '', lastName: '', phone: '', email: '', delivery: 'branch', city: '', cityRef: '', branch: '', branchRef: '', street: '', building: '', apartment: '', note: '' };
export const NP_REF = /^[a-f0-9-]{20,40}$/i;
export const CYRILLIC_NAME = /^[\p{Script=Cyrillic}'’ʼ\s-]+$/u;
const limits: Record<keyof CheckoutDetails, number> = { firstName: 60, lastName: 60, phone: 20, email: 120, delivery: 10, city: 80, cityRef: 40, branch: 200, branchRef: 40, street: 120, building: 20, apartment: 20, note: 1000 };

/** Required fields for the chosen delivery method. */
export function requiredFields(details: CheckoutDetails): (keyof CheckoutDetails)[] {
  return ['firstName', 'lastName', 'phone', 'email', 'city', ...(details.delivery === 'courier' ? ['street', 'building'] as const : ['branch'] as const)];
}

/** Field names that are missing or invalid; empty when the details can be submitted. */
export function invalidFields(details: CheckoutDetails): (keyof CheckoutDetails)[] {
  const invalid = new Set(requiredFields(details).filter((field) => !details[field].trim()));
  (Object.keys(limits) as (keyof CheckoutDetails)[]).forEach((field) => { if (typeof details[field] !== 'string' || details[field].length > limits[field]) invalid.add(field); });
  if (details.phone && !validPhone(details.phone)) invalid.add('phone');
  if (details.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) invalid.add('email');
  // Nova Poshta accepts recipient names in Cyrillic only (as on maruderm), whatever the customer's account says.
  (['firstName', 'lastName'] as const).forEach((field) => { if (details[field].trim() && !CYRILLIC_NAME.test(details[field].trim())) invalid.add(field); });
  if (details.delivery !== 'branch' && details.delivery !== 'courier') invalid.add('delivery');
  // City and branch must be picked from the Nova Poshta lists, not just typed.
  if (!NP_REF.test(details.cityRef)) invalid.add('city');
  if (details.delivery === 'branch' && !NP_REF.test(details.branchRef)) invalid.add('branch');
  return [...invalid];
}

/** Copies only known string fields from untrusted input. */
export function readDetails(input: unknown): CheckoutDetails {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const details = { ...emptyDetails };
  for (const key of Object.keys(emptyDetails) as (keyof CheckoutDetails)[]) {
    if (typeof source[key] === 'string') (details as Record<string, string>)[key] = (source[key] as string).slice(0, 2000);
  }
  return details;
}

export function deliveryLabel(details: CheckoutDetails) {
  return details.delivery === 'courier' ? 'Кур’єр Нової пошти' : 'Відділення Нової пошти';
}

export function deliveryAddress(details: CheckoutDetails) {
  return details.delivery === 'courier'
    ? `${details.city}, ${details.street} ${details.building}${details.apartment ? `, кв. ${details.apartment}` : ''}`
    : `${details.city}, ${details.branch}`;
}

export function hryvnias(kopecks: number) {
  return new Intl.NumberFormat('uk-UA', { style: 'currency', currency: 'UAH', maximumFractionDigits: 0 }).format(Math.ceil(kopecks / 100));
}
