import { NextRequest, NextResponse } from 'next/server';
import { novaPoshtaSearch } from '@/lib/nova-poshta-server';
/** Branches and parcel lockers of one city, 20 per page. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const city = params.get('city') ?? '';
  if (!/^[a-f0-9-]{20,40}$/i.test(city)) return NextResponse.json({ error: 'Спочатку оберіть місто.' }, { status: 400 });
  const page = String(Math.min(100, Math.max(1, Number(params.get('page')) || 1)));
  // Optional cart parcel: kg in total, heaviest box, fits a parcel locker.
  const weight = Math.min(5000, Math.max(0, Number(params.get('weight')) || 0));
  const parcel: Record<string, string> = weight > 0 ? { weight: String(weight), place: String(Math.min(weight, Math.max(0, Number(params.get('place')) || weight))), locker: params.get('locker') === '1' ? '1' : '0' } : {};
  try {
    return NextResponse.json(await novaPoshtaSearch('branches', { city, page, query: (params.get('query') ?? '').trim().slice(0, 60), ...parcel }), { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch { return NextResponse.json({ error: 'Не вдалося завантажити відділення. Спробуйте ще раз.' }, { status: 502 }); }
}
