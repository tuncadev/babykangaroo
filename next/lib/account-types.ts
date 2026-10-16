/** The signed-in customer as the storefront sees it (no WordPress session data). */
export type Customer = { id: number; email: string; firstName: string; lastName: string; phone: string; registered: string };

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];

/** "березня 2025" for "Ви з нами з …". */
export function memberSince(registered: string) {
  const date = new Date(registered);
  return Number.isNaN(date.getTime()) ? '' : `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export const initials = (customer: Pick<Customer, 'firstName' | 'lastName' | 'email'>) =>
  ((customer.firstName[0] ?? '') + (customer.lastName[0] ?? '')).toUpperCase() || customer.email[0]?.toUpperCase() || '';

export type AccountOrderItem = { name: string; quantity: number; option: string; image: string; slug: string; price: number; total: number };
export type AccountOrder = {
  id: number; number: string; date: string; status: string; total: number; items: AccountOrderItem[];
  delivery: { method: 'branch' | 'courier' | ''; title: string; city: string; line: string; ttn: string; eta: string };
  payment: string; paid: boolean; payable: boolean;
};
/** The detail page adds the totals. */
export type AccountOrderDetail = AccountOrder & { subtotal: number; shipping: number; discount: number; note: string };
export type OrderSummary = { orders: AccountOrder[]; total: number; inTransit: number };

/** WooCommerce statuses as the shopper sees them; step is the position in the four-hop tracker (-1: none). */
const STATUSES: Record<string, { label: string; tone: string; step: number }> = {
  pending: { label: 'Очікує оплати', tone: 'amber', step: 0 },
  'on-hold': { label: 'Очікує оплати', tone: 'amber', step: 0 },
  processing: { label: 'В обробці', tone: 'ice', step: 1 },
  shipped: { label: 'В дорозі', tone: 'navy', step: 2 },
  completed: { label: 'Отримано', tone: 'green', step: 3 },
  cancelled: { label: 'Скасовано', tone: 'muted', step: -1 },
  failed: { label: 'Не оплачено', tone: 'muted', step: -1 },
  refunded: { label: 'Повернено', tone: 'muted', step: -1 },
};
export const orderStatus = (status: string) => STATUSES[status] ?? { label: status, tone: 'muted', step: -1 };
export const ACTIVE_STATUSES = ['pending', 'on-hold', 'processing', 'shipped'];

export const ORDER_STEPS = [
  { label: 'Прийнято', icon: 'clipboard-check' },
  { label: 'Готуємо', icon: 'package' },
  { label: 'В дорозі', icon: 'truck' },
  { label: 'Отримано', icon: 'house' },
];

/** "16 жовтня" for an expected delivery date (YYYY-MM-DD or ISO). */
export function shortDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "12 жовтня 2026" */
export function orderDate(iso: string) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** Ukrainian plural: plural(5, ['адреса', 'адреси', 'адрес']) → "адрес". */
export function plural(count: number, forms: [string, string, string]) {
  const tens = count % 100, units = count % 10;
  return tens >= 11 && tens <= 14 ? forms[2] : units === 1 ? forms[0] : units >= 2 && units <= 4 ? forms[1] : forms[2];
}
