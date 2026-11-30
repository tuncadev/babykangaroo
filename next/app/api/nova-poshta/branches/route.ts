import { NextRequest, NextResponse } from 'next/server';
import { novaPoshtaSearch } from '@/lib/nova-poshta-server';
import { CART_COOKIE, storeRequest } from '@/lib/cart-server';
/** Branches and parcel lockers of one city, 20 per page. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const city = params.get('city') ?? '';
  if (!/^[a-f0-9-]{20,40}$/i.test(city)) return NextResponse.json({ error: 'Спочатку оберіть місто.' }, { status: 400 });
  const page = String(Math.min(100, Math.max(1, Number(params.get('page')) || 1)));
  // Optional cart parcel: kg in total, heaviest box, fits a parcel locker.
  const weight = Math.min(5000, Math.max(0, Number(params.get('weight')) || 0));
  const parcel: Record<string, string> = weight > 0 ? { weight: String(weight), place: String(Math.min(weight, Math.max(0, Number(params.get('place')) || weight))), locker: params.get('locker') === '1' ? '1' : '0' } : {};
  const query = (params.get('query') ?? '').trim().slice(0, 60);
  const checkout = params.get('checkout') === '1';
  const headers = { 'Cache-Control': checkout ? 'private, no-store' : 'public, max-age=600' };
  try {
    if (checkout) {
      const token = request.cookies.get(CART_COOKIE)?.value;
      const data = token ? (await storeRequest('', token)).data : null;
      const packaging = data?.extensions?.['babykangaroo-packaging'];
      const packed = packaging?.packedBranchCheckout === true ? packaging.branchRequirements : null;
      if (!packed) return NextResponse.json({ items: [], hasMore: false }, { headers });
      return NextResponse.json(await novaPoshtaSearch('branches', { city, page, query, checkout: '1', packed: JSON.stringify(packed) }), { headers });
    }
    return NextResponse.json(await novaPoshtaSearch('branches', { city, page, query, ...parcel }), { headers });
  } catch { return NextResponse.json({ error: 'Не вдалося завантажити відділення. Спробуйте ще раз.' }, { status: 502, headers }); }
}
