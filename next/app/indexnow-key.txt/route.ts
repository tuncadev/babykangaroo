import { site } from '@/lib/site';

// IndexNow ownership proof; scripts/seo/indexnow.sh sends this URL as keyLocation.
export function GET() {
  return new Response(site.indexNowKey, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
