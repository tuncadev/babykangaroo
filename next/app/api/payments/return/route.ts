import { NextRequest, NextResponse } from 'next/server';
/**
 * The payment page sends the customer back here (monopay with GET, Hutko with a form POST). The result
 * page asks WordPress, which asks the provider, so nothing in this request is trusted.
 */
function back(request: NextRequest) {
  return NextResponse.redirect(new URL('/checkout/result', request.url), 303);
}
export const GET = back;
export const POST = back;
