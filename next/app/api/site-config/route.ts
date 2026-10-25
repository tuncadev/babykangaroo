import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';

/** Public tag IDs for components/analytics/AdTags.tsx, read from the runtime env (GTM_ID, META_PIXEL_ID). */
export function GET() {
  const gtm = /^GTM-[A-Z0-9]{4,12}$/.test(process.env.GTM_ID ?? '') ? process.env.GTM_ID! : '';
  const pixel = /^\d{6,20}$/.test(process.env.META_PIXEL_ID ?? '') ? process.env.META_PIXEL_ID! : '';
  return NextResponse.json({ gtm, pixel }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
