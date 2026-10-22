import { wordpressHeaders, wordpressResponse, wordpressRestUrl } from '@/lib/wordpress';
import { publicMedia } from '@/lib/media';
import { NextRequest, NextResponse } from 'next/server';
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: 'Товар не знайдено.' }, { status: 404 });
  try {
    const url = wordpressRestUrl(`/babykangaroo/v1/products/${id}/options`);
    const response = await wordpressResponse(url, { headers: wordpressHeaders(), cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const data = await response.json();
    return NextResponse.json(response.ok ? publicMedia(data) : { error: data.message ?? 'Товар недоступний.' }, { status: response.status, headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: 'Не вдалося завантажити варіанти. Спробуйте ще раз.' }, { status: 502 }); }
}
