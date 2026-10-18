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
/** With the cart's parcel only branches and lockers that take it are listed (checked again when the order is placed). */
export const searchBranches = (cityRef: string, query: string, page: number, parcel?: CartParcel | null) => lookup(`/api/nova-poshta/branches?city=${cityRef}&page=${page}&query=${encodeURIComponent(query)}`
  + (parcel ? `&weight=${parcel.weight}&place=${parcel.place}&locker=${parcel.locker ? 1 : 0}` : ''));
