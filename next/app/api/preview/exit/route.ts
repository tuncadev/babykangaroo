import { NextRequest, NextResponse } from 'next/server';
import { PREVIEW_COOKIE } from '@/lib/preview';
export async function POST(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/', request.url), 303);
  response.cookies.delete(PREVIEW_COOKIE);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
