import 'server-only';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';
import type { NovaPoshtaPage } from './nova-poshta';

/** Nova Poshta directory search in WordPress (babykangaroo-nova-poshta mu-plugin); the directory changes rarely. */
export async function novaPoshtaSearch(route: 'cities' | 'branches', params: Record<string, string>): Promise<NovaPoshtaPage> {
  const url = wordpressRestUrl(`/babykangaroo/v1/nova-poshta/${route}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const cache = params.checkout === '1' ? { cache: 'no-store' as const } : { next: { revalidate: 3600 } };
  const response = await fetch(url, { headers: wordpressHeaders(), ...cache, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Nova Poshta search failed: ${response.status}`);
  const data = await response.json();
  return { items: Array.isArray(data.items) ? data.items : [], hasMore: data.hasMore === true };
}
