import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
export const PREVIEW_COOKIE = 'bk_homepage_preview';
export function validPreview(token: string | undefined): token is string {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!token || !secret || !/^\d+\.\d+\.[a-f0-9]{64}$/.test(token)) return false;
  const [expires, user, signature] = token.split('.');
  const now = Math.floor(Date.now() / 1000);
  if (Number(expires) <= now || Number(expires) > now + 3600 || Number(user) < 1) return false;
  const expected = createHmac('sha256', secret).update(`${expires}.${user}`).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
