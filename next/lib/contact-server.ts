import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';

/**
 * Contact requests go server-to-server to the WordPress mu-plugin babykangaroo-contact, signed with the shared
 * preview secret like the account endpoints (time + HMAC). The browser never talks to WordPress, so the
 * pre-launch Basic auth and the secret stay on the server.
 */
export class ContactError extends Error {
  constructor(public status: number, message: string, public errors: Record<string, string> = {}) { super(message); }
}

async function signedPost<T>(route: string, body: BodyInit, signed: string, json: boolean): Promise<T> {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret) throw new ContactError(503, 'Форма тимчасово недоступна. Зателефонуйте нам, будь ласка.');
  const time = String(Math.floor(Date.now() / 1000));
  let response: Response;
  try {
    response = await fetch(wordpressRestUrl(`/babykangaroo/v1/contact/${route}`), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(30000),
      headers: wordpressHeaders({
        ...(json ? { 'Content-Type': 'application/json' } : {}),
        'X-BabyKangaroo-Time': time,
        'X-BabyKangaroo-Signature': createHmac('sha256', secret).update(`${time}.${signed}`).digest('hex'),
      }),
    });
  } catch {
    throw new ContactError(503, 'Не вдалося надіслати. Перевірте інтернет і спробуйте ще раз.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ContactError(response.status, typeof data.message === 'string' ? data.message : 'Не вдалося надіслати. Спробуйте ще раз.', data.data?.errors ?? {});
  return data as T;
}

export function submitContact(payload: Record<string, unknown>) {
  const body = JSON.stringify(payload);
  return signedPost<{ number: string }>('submit', body, body, true);
}

/** One file chunk; WordPress checks the signature over the meta JSON and the chunk's SHA-256. */
export async function uploadChunk(meta: Record<string, unknown>, chunk: Blob) {
  const metaJson = JSON.stringify(meta);
  const hash = createHash('sha256').update(Buffer.from(await chunk.arrayBuffer())).digest('hex');
  const form = new FormData();
  form.set('meta', metaJson);
  form.set('chunk', chunk, 'chunk.bin');
  return signedPost<{ upload: string; received: number; complete: boolean }>('upload', form, `${metaJson}.${hash}`, false);
}
