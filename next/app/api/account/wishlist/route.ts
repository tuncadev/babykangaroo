import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_COOKIE, AccountError, accountRequest } from '@/lib/account-server';
import { sameOrigin } from '@/lib/same-origin';
const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' };
const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id) => Number.isSafeInteger(id) && id > 0).slice(0, 500) : []);

/** The signed-in customer's favourites; signed-out visitors keep theirs in the browser. */
export async function GET(request: NextRequest) {
  const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
  if (!session) return NextResponse.json({ signedIn: false }, { headers });
  try {
    return NextResponse.json({ signedIn: true, ...(await accountRequest<{ ids: number[] }>('wishlist', { session })) }, { headers });
  } catch (error) {
    if (error instanceof AccountError && error.status === 401) return NextResponse.json({ signedIn: false }, { headers });
    return NextResponse.json({ error: 'Не вдалося завантажити обране з кабінету.' }, { status: 502, headers });
  }
}

/** Saves the list ({ids}); with merge:true it adds the browser's list to the account's on sign-in. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
  if (!session) return NextResponse.json({ error: 'Увійдіть до кабінету.' }, { status: 401, headers });
  try {
    const input = await request.json().catch(() => ({}));
    return NextResponse.json(await accountRequest<{ ids: number[] }>('wishlist/save', { session, ids: ids(input?.ids), merge: input?.merge === true }), { headers });
  } catch (error) {
    return NextResponse.json({ error: 'Не вдалося зберегти обране в кабінеті.' }, { status: error instanceof AccountError ? error.status : 502, headers });
  }
}
