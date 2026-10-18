import { NextRequest, NextResponse } from 'next/server';
import { ContactError, uploadChunk } from '@/lib/contact-server';
import { UPLOAD_CHUNK } from '@/lib/contact-reasons';
import { sameOrigin } from '@/lib/same-origin';
import { clientIp } from '@/lib/tracking-server';
const headers = { 'Cache-Control': 'private, no-store' };

/** One chunk of a contact attachment (multipart: meta JSON + chunk). WordPress checks type, size and order. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > UPLOAD_CHUNK + 64 * 1024) throw new ContactError(413, 'Запит завеликий.');
    const form = await request.formData().catch(() => null);
    const chunk = form?.get('chunk');
    const rawMeta = form?.get('meta');
    if (!(chunk instanceof Blob) || typeof rawMeta !== 'string' || chunk.size < 1 || chunk.size > UPLOAD_CHUNK || rawMeta.length > 1000) throw new ContactError(400, 'Некоректний запит.');
    let meta: Record<string, unknown>;
    try { meta = JSON.parse(rawMeta); } catch { throw new ContactError(400, 'Некоректний запит.'); }
    const result = await uploadChunk({
      upload: String(meta.upload ?? '').slice(0, 40), reason: String(meta.reason ?? '').slice(0, 20), name: String(meta.name ?? '').slice(0, 180),
      size: Number(meta.size) || 0, offset: Number(meta.offset) || 0, ip: clientIp(request),
    }, chunk);
    return NextResponse.json(result, { headers });
  } catch (error) {
    const known = error instanceof ContactError ? error : new ContactError(500, 'Не вдалося завантажити файл.');
    return NextResponse.json({ error: known.message }, { status: known.status, headers });
  }
}
