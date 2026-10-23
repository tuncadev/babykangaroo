import { NextRequest, NextResponse } from 'next/server';
import { wordpressHeaders, wordpressRestUrl } from '@/lib/wordpress';
/**
 * Provider notifications (server to server). WordPress is not public, so the storefront relays the raw
 * body and signature header (X-Sign for monopay, signature for «Покупка частинами»); WordPress verifies them and re-reads the payment from the provider.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ provider: string }> }) {
  const { provider } = await context.params;
  if (!/^[a-z]{2,20}$/.test(provider)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await request.text();
  if (body.length > 64000) return NextResponse.json({ error: 'Too large' }, { status: 413 });
  try {
    const response = await fetch(wordpressRestUrl(`/babykangaroo/v1/payments/${provider}/callback`), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(25000),
      headers: wordpressHeaders({ 'Content-Type': request.headers.get('content-type') ?? 'application/json', 'X-Sign': request.headers.get('x-sign') ?? '', Signature: request.headers.get('signature') ?? '' }),
    });
    return NextResponse.json({ received: response.ok }, { status: response.ok ? 200 : response.status === 400 ? 400 : 502, headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ received: false }, { status: 502 }); }
}
