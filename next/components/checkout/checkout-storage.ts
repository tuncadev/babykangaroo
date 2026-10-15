import { readDetails, type CheckoutDetails } from '@/lib/checkout-types';
// Contact and delivery details live only in this tab (sessionStorage) between the delivery and payment steps.
const KEY = 'bk-checkout-details';
export function loadDetails(): CheckoutDetails | null {
  try { const saved = sessionStorage.getItem(KEY); return saved ? readDetails(JSON.parse(saved)) : null; } catch { return null; }
}
export function saveDetails(details: CheckoutDetails) {
  try { sessionStorage.setItem(KEY, JSON.stringify(details)); } catch { /* the payment step then asks for the details again */ }
}
export function clearDetails() {
  try { sessionStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}
