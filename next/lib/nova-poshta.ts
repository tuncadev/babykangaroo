/** Nova Poshta directory entries as the checkout pickers use them. */
export type NovaPoshtaEntry = { ref: string; name: string; type?: string };
export type NovaPoshtaPage = { items: NovaPoshtaEntry[]; hasMore: boolean };
