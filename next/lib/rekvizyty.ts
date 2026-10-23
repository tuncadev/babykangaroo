/** Shareable bank details page (owner decision 2026-10-23, as on maruderm): public, noindex, outside the sitemap and footer. */
export const BANK_DETAILS_PATH = '/rekvizyty';

/** /rekvizyty?order=…&amount=… prefills the QR with the order's purpose and sum (hryvnias). */
export const bankDetailsHref = (orderNumber: string, amount: number) =>
  `${BANK_DETAILS_PATH}?${new URLSearchParams({ order: orderNumber, amount: String(amount) })}`;
