/** Checkout data shared by the checkout pages (browser) and /api/checkout (server). */
export type CheckoutDetails = {
  firstName: string; lastName: string; phone: string; email: string;
  delivery: 'branch' | 'courier';
  city: string; branch: string; street: string; building: string; apartment: string;
  note: string;
};
export type PaymentMethod = { id: string; title: string; description: string; kind: 'online' | 'receipt' | 'bank' | 'other'; test: boolean };
/** paid/pending/failed: online payments; accepted: offline methods (cash on delivery, bank transfer). */
export type OrderResult = {
  id: number; number: string; outcome: 'paid' | 'pending' | 'failed' | 'accepted'; status: string;
  total: number; currency: string; method: string; methodTitle: string; test: boolean; redirect: string | null;
};

export const emptyDetails: CheckoutDetails = { firstName: '', lastName: '', phone: '', email: '', delivery: 'branch', city: '', branch: '', street: '', building: '', apartment: '', note: '' };
const limits: Record<keyof CheckoutDetails, number> = { firstName: 60, lastName: 60, phone: 20, email: 120, delivery: 10, city: 80, branch: 160, street: 120, building: 20, apartment: 20, note: 1000 };

/** Required fields for the chosen delivery method. */
export function requiredFields(details: CheckoutDetails): (keyof CheckoutDetails)[] {
  return ['firstName', 'lastName', 'phone', 'email', 'city', ...(details.delivery === 'courier' ? ['street', 'building'] as const : ['branch'] as const)];
}

/** Field names that are missing or invalid; empty when the details can be submitted. */
export function invalidFields(details: CheckoutDetails): (keyof CheckoutDetails)[] {
  const invalid = new Set(requiredFields(details).filter((field) => !details[field].trim()));
  (Object.keys(limits) as (keyof CheckoutDetails)[]).forEach((field) => { if (typeof details[field] !== 'string' || details[field].length > limits[field]) invalid.add(field); });
  if (details.phone && !/^\+?[\d\s()-]{10,20}$/.test(details.phone.trim())) invalid.add('phone');
  if (details.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) invalid.add('email');
  if (details.delivery !== 'branch' && details.delivery !== 'courier') invalid.add('delivery');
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
