import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import AuthView, { type ResetLink } from '@/components/account/AuthView';
import { accountRequest, currentCustomer, safeNext } from '@/lib/account-server';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Вхід до кабінету — BabyKangaroo', description: 'Увійдіть або створіть особистий кабінет BabyKangaroo.', robots: { index: false, follow: false } };

/** Sign in, register, forgotten password; the reset email links here with ?reset=<key>&login=<login>. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; login?: string }> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  let reset: ResetLink | null = null;
  if (params.reset && params.login) {
    const link = { login: params.login.slice(0, 80), key: params.reset.slice(0, 80) };
    const { valid } = await accountRequest<{ valid: boolean }>('password/check', link).catch(() => ({ valid: false }));
    reset = { ...link, valid };
  } else if (await currentCustomer()) redirect(next);
  return <StorefrontShell><main id="main" className="account-page"><AuthView next={next} reset={reset} /></main></StorefrontShell>;
}
