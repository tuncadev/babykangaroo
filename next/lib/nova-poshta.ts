import type { CartParcel } from './commerce-types';

/** Nova Poshta directory entries as the checkout pickers use them. */
export type NovaPoshtaEntry = { ref: string; name: string; type?: string };
export type NovaPoshtaPage = { items: NovaPoshtaEntry[]; hasMore: boolean };

/** Browser lookups for the pickers: city search, then branches of the chosen city. */
async function lookup(path: string): Promise<NovaPoshtaPage> {
  const response = await fetch(path);
  if (!response.ok) throw new Error('lookup failed');
  return response.json();
}
export const searchCities = (query: string) => lookup(`/api/nova-poshta/cities?query=${encodeURIComponent(query)}`);
/** Packed checkout uses the authoritative Woo cart; address-book browsing remains unfiltered. */
export const searchBranches = (cityRef: string, query: string, page: number, packed = false, legacy?: Pick<CartParcel, 'weight' | 'place' | 'locker'>) => lookup(
  `/api/nova-poshta/branches?city=${cityRef}&page=${page}&query=${encodeURIComponent(query)}`
  + (packed ? '&checkout=1' : legacy ? `&weight=${legacy.weight}&place=${legacy.place}&locker=${legacy.locker ? 1 : 0}` : ''));
