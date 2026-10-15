import { NextRequest, NextResponse } from 'next/server';
import { novaPoshtaSearch } from '@/lib/nova-poshta-server';
/** City search for the checkout (WC Ukr Shipping directory via WordPress). */
export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get('query') ?? '').trim().slice(0, 60);
  if (query.length < 2) return NextResponse.json({ items: [], hasMore: false });
  try {
    return NextResponse.json(await novaPoshtaSearch('cities', { query }), { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch { return NextResponse.json({ error: 'Не вдалося завантажити міста. Спробуйте ще раз.' }, { status: 502 }); }
}
