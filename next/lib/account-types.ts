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
