import { NextRequest, NextResponse } from 'next/server';
import { ACCOUNT_COOKIE, AccountError, accountCookieOptions, accountRequest, type SignedIn } from '@/lib/account-server';
import { sameOrigin } from '@/lib/same-origin';
import { secureCookie } from '@/lib/secure-cookie';
import { clientIp } from '@/lib/tracking-server';
const headers = { 'Cache-Control': 'private, no-store' };
const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const password = (value: unknown) => (typeof value === 'string' && value.length <= 200 ? value : '');

/**
 * Sign-in, registration, sign-out, password reset and the profile actions (details, password, news, sign out everywhere, delete). WordPress answers through the signed account endpoints;
 * the browser only ever receives the customer's public details and the HttpOnly session cookie.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  const { action } = await context.params;
  try {
    const raw = await request.text();
    if (raw.length > 4000) throw new AccountError(413, 'Запит завеликий.');
    let input: Record<string, unknown> = {};
    try { input = raw ? JSON.parse(raw) : {}; } catch { throw new AccountError(400, 'Некоректний запит.'); }
    const ip = clientIp(request);
    switch (action) {
      case 'login':
        return signedIn(request, await accountRequest<SignedIn>('login', { login: text(input.login), password: password(input.password), remember: input.remember === true, ip }));
      case 'register':
        if (input.consent !== true) throw new AccountError(400, 'Підтвердьте згоду з умовами та політикою конфіденційності.');
        return signedIn(request, await accountRequest<SignedIn>('register', {
          firstName: text(input.firstName, 80), lastName: text(input.lastName, 80), email: text(input.email), phone: text(input.phone, 30), password: password(input.password), ip,
        }));
      case 'forgot':
        await accountRequest('password/forgot', { email: text(input.email), ip });
        return NextResponse.json({ sent: true }, { headers });
      case 'reset':
        return signedIn(request, await accountRequest<SignedIn>('password/reset', { login: text(input.login, 80), key: text(input.key, 80), password: password(input.password) }));
      case 'profile':
        return NextResponse.json(await accountRequest('profile', {
          session: session(request), firstName: text(input.firstName, 80), lastName: text(input.lastName, 80), phone: text(input.phone, 30), email: text(input.email), password: password(input.password),
        }), { headers });
      case 'notifications':
        return NextResponse.json(await accountRequest('notifications', { session: session(request), news: input.news === true }), { headers });
      case 'password-change':
        return signedIn(request, await accountRequest<SignedIn>('password/change', { session: session(request), current: password(input.current), next: password(input.next) }));
      case 'logout-all':
      case 'delete': {
        await accountRequest(action === 'delete' ? 'delete' : 'logout/all', { session: session(request), ...(action === 'delete' ? { password: password(input.password) } : {}) });
        const response = NextResponse.json({ ok: true }, { headers });
        response.cookies.delete(ACCOUNT_COOKIE);
        return response;
      }
      case 'logout': {
        const session = request.cookies.get(ACCOUNT_COOKIE)?.value;
        if (session) await accountRequest('logout', { session }).catch(() => undefined);
        const response = NextResponse.json({ ok: true }, { headers });
        response.cookies.delete(ACCOUNT_COOKIE);
        return response;
      }
      default:
        return NextResponse.json({ error: 'Not found' }, { status: 404, headers });
    }
  } catch (error) {
    return NextResponse.json({ error: error instanceof AccountError ? error.message : 'Не вдалося виконати запит. Спробуйте ще раз.' }, { status: error instanceof AccountError ? error.status : 502, headers });
  }
}

function session(request: NextRequest) {
  const value = request.cookies.get(ACCOUNT_COOKIE)?.value;
  if (!value) throw new AccountError(401, 'Увійдіть до кабінету.');
  return value;
}

function signedIn(request: NextRequest, result: SignedIn) {
  const response = NextResponse.json({ customer: result.customer }, { headers });
  response.cookies.set(ACCOUNT_COOKIE, result.session, accountCookieOptions(secureCookie(request), result.expires));
  return response;
}
