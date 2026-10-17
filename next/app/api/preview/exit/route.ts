import { draftMode } from 'next/headers';
import { PREVIEW_COOKIE } from '@/lib/preview';
import { redirectToPath } from '@/lib/local-redirect';
export async function POST() {
  (await draftMode()).disable();
  const response = redirectToPath('/');
  response.cookies.delete(PREVIEW_COOKIE);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
