import { createHmac, timingSafeEqual } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CATALOG_TAG } from '@/lib/wordpress';

/**
 * On-demand refresh of the cached catalog. Called by WordPress (theme module Revalidation) after catalog changes
 * and by deploy/server/release.sh for build pages. Signed with the shared preview secret like the account and
 * contact endpoints: X-BabyKangaroo-Time (unix seconds, ±5 min) and X-BabyKangaroo-Signature =
 * HMAC-SHA256("<time>.<raw body>"). Body: {} for the catalog; {"all": true} expires every page;
 * {"paths": ["/about"]} additionally refreshes those pages.
 */
export const dynamic = 'force-dynamic';

const MAX_AGE = 300;
const MAX_BODY = 4096;
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function signed(body: string, time: string | null, signature: string | null): boolean {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret || !time || !signature || !/^\d{1,12}$/.test(time) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(time)) > MAX_AGE) return false;
  const expected = createHmac('sha256', secret).update(`${time}.${body}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return Response.json({ revalidated: false }, { status: 413, headers });
  const body = await request.text();
  if (body.length > MAX_BODY) return Response.json({ revalidated: false }, { status: 413, headers });
  if (!signed(body, request.headers.get('x-babykangaroo-time'), request.headers.get('x-babykangaroo-signature'))) {
    return Response.json({ revalidated: false }, { status: 401, headers });
  }
  let payload: { all?: unknown; paths?: unknown } = {};
  try {
    const parsed: unknown = body ? JSON.parse(body) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed;
  } catch {
    return Response.json({ revalidated: false }, { status: 400, headers });
  }
  // 'max': the next visitor still gets the cached page at once while it is rebuilt with fresh data.
  revalidateTag(CATALOG_TAG, 'max');
  const all = payload.all === true;
  if (all) revalidatePath('/', 'layout');
  const paths = Array.isArray(payload.paths)
    ? payload.paths.filter((path): path is string => typeof path === 'string' && /^\/[^\s?#]{0,200}$/.test(path)).slice(0, 20)
    : [];
  paths.forEach((path) => revalidatePath(path));
  return Response.json({ revalidated: true, all, paths, now: Date.now() }, { headers });
}
