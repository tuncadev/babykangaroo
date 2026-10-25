import type { ProductSummary } from './homepage-types';

export type CampaignFamily = { label: string; singular: string; title: string; accent: string; intro: string; note: string; imageSlug: string; terms: string[] };
export type CampaignSettings = {
  heroEyebrow: string; heroTitle: string; heroAccent: string; heroLead: string; featuredSlug: string;
  roomWhiteSlug: string; roomOakSlug: string; roomTitle: string; roomAccent: string; roomLead: string;
  families: Record<string, CampaignFamily>;
};
export type CampaignOffer = { id: number; price: number; image: string; lift: 'lift' | 'base' | null };
/** Allowlisted ProductSummary plus a compact offer index; no full descriptions, wholesale data or fixture IDs. */
export type CampaignItem = { product: ProductSummary; family: string; measure: string; feature: string; mattress: boolean; offers: CampaignOffer[]; variantCount: number };
export const campaignHref = (item: CampaignItem, offer?: CampaignOffer) => `/campaigns/product/${encodeURIComponent(item.product.slug)}${offer ? `?v=${offer.id}` : ''}`;
export const collectionHref = (family = 'all') => `/campaigns/collection?family=${encodeURIComponent(family)}`;
export function familyItems(items: CampaignItem[], family: string) { return family === 'all' ? items : items.filter(item => item.family === family); }
export function familyImage(items: CampaignItem[], key: string, family: CampaignFamily) { return items.find(item => item.product.slug === family.imageSlug) ?? familyItems(items, key)[0]; }
export function mixedItems(items: CampaignItem[], keys: string[], perFamily?: number) {
  const lists = keys.map(key => familyItems(items, key));
  const count = perFamily ?? Math.max(0, ...lists.map(list => list.length));
  return Array.from({ length: count }, (_, index) => lists.map(list => list[index]).filter((item): item is CampaignItem => !!item)).flat();
}
