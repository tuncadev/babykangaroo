import { NextRequest, NextResponse } from 'next/server';
import { draftMode } from 'next/headers';
import { PREVIEW_COOKIE, validPreview } from '@/lib/preview';
import { redirectToPath } from '@/lib/local-redirect';
import { secureCookie } from '@/lib/secure-cookie';
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get('token');
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!validPreview(token ?? undefined)) return new NextResponse('Посилання недійсне або його термін минув. Відкрийте новий перегляд у WordPress.', { status: 403, headers });
  // Draft mode makes pages render per request for this browser only; everyone else keeps the static pages.
  (await draftMode()).enable();
  const response = redirectToPath('/');
  Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
  response.cookies.set(PREVIEW_COOKIE, token!, { httpOnly: true, secure: secureCookie(request), sameSite: 'lax', path: '/', expires: new Date(Number(token!.split('.')[0]) * 1000) });
  return response;
}
