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
export const searchBranches = (cityRef: string, query: string, page: number) => lookup(`/api/nova-poshta/branches?city=${cityRef}&page=${page}&query=${encodeURIComponent(query)}`);
