import { redirectToPath } from '@/lib/local-redirect';
/**
 * The payment page sends the customer back here (monopay with GET; POST is accepted for providers that return with a form). The result
 * page asks WordPress, which asks the provider, so nothing in this request is trusted.
 */
function back() {
  return redirectToPath('/checkout/result');
}
export const GET = back;
export const POST = back;
