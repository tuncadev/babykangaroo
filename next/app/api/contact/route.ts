import { NextRequest, NextResponse } from 'next/server';
import { ContactError, submitContact } from '@/lib/contact-server';
import { sameOrigin } from '@/lib/same-origin';
import { clientIp } from '@/lib/tracking-server';
const headers = { 'Cache-Control': 'private, no-store' };
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');

/** «Зв'яжіться з нами»: forwards the form to WordPress (babykangaroo-contact), which validates, stores and mails it. */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Недозволений запит.' }, { status: 403, headers });
  try {
    const raw = await request.text();
    if (raw.length > 20000) throw new ContactError(413, 'Запит завеликий.');
    let input: Record<string, unknown>;
    try { input = JSON.parse(raw); } catch { throw new ContactError(400, 'Некоректний запит.'); }
    const fields: Record<string, string | string[]> = {};
    if (input.fields && typeof input.fields === 'object') {
      for (const [key, value] of Object.entries(input.fields as Record<string, unknown>).slice(0, 20)) {
        fields[key.slice(0, 40)] = Array.isArray(value) ? value.slice(0, 10).map((item) => text(item, 100)) : text(value, 300);
      }
    }
    const result = await submitContact({
      reason: text(input.reason, 20), fields, message: text(input.message, 2000), name: text(input.name, 80), phone: text(input.phone, 30),
      email: text(input.email, 120), channel: text(input.channel, 40), consent: input.consent === true, website: text(input.website, 200),
      files: Array.isArray(input.files) ? input.files.slice(0, 5).map((id) => text(id, 40)) : [],
      page: text(request.headers.get('referer'), 300), ip: clientIp(request),
    });
    return NextResponse.json({ number: result.number }, { headers });
  } catch (error) {
    const known = error instanceof ContactError ? error : new ContactError(500, 'Не вдалося надіслати. Спробуйте ще раз.');
    return NextResponse.json({ error: known.message, errors: known.errors }, { status: known.status, headers });
  }
}
