import 'server-only';
import { cache } from 'react';
import { requireCatalog } from './storefront-data';
import { wordpressFetch } from './wordpress';
import { getVariants, type Variant } from './variants';
import { getBusiness } from './business';
import { isBuildPhase } from './build-phase';
import { plain } from './commerce-types';
import { flatCategories, type Product } from './homepage-types';
import { traitsOf } from './catalog-facets';
import type { CampaignSettings, CampaignItem, CampaignOffer } from './campaigns';

function measure(product: Product): string {
  const sizes = [...traitsOf(product).sizes];
  if (sizes.length) return sizes.map(value => value.replace(/(\d+)×(\d+)/, (_, a: string, b: string) => `${Number(a) / 10} × ${Number(b) / 10}`)).join(' / ') + ' см';
  const text = plain(product.excerpt || product.description);
  const match = /спальне місце\s*(\d{3,4})\s*[×хx*]\s*(\d{3,4})/i.exec(text);
  if (match) return `${Number(match[1]) / 10} × ${Number(match[2]) / 10} см`;
  return product.categoryLabel;
}
function offersOf(variants: Variant[], product: Product): CampaignOffer[] {
  const offers: CampaignOffer[] = variants.filter(v => v.stockStatus !== 'outofstock').map(v => {
    const option = v.attributes.find(a => /механізм/i.test(a.name) || /механізм/i.test(a.value));
    return { id: v.id, price: v.price, image: v.image || product.image, lift: option ? (/^без/i.test(option.value) ? 'base' as const : 'lift' as const) : null };
  });
  if (!product.variable && product.price !== null && product.stockStatus !== 'outofstock') offers.push({ id: product.id, price: product.price, image: product.image, lift: null });
  // Only the least expensive offer per mechanism is needed by cards; full options are fetched at purchase time.
  return [null, 'base', 'lift'].flatMap(lift => {
    const choice = offers.filter(offer => offer.lift === lift).sort((a,b) => a.price - b.price)[0];
    return choice ? [choice] : [];
  });
}

export const getCampaignData = cache(async () => {
  const data = await requireCatalog();
  if (isBuildPhase()) return { ...data, settings: null, items: [] as CampaignItem[], business: null };
  const [settings, variants, business] = await Promise.all([wordpressFetch<CampaignSettings>('/babykangaroo/v1/campaigns'), getVariants(), getBusiness()]);
  const categories = flatCategories(data.categories);
  const belongs = (product: Product, roots: string[]) => {
    const ids = new Set<number>();
    for (const category of categories) {
      let current = category;
      while (current) {
        if (roots.includes(current.slug)) { ids.add(category.id); break; }
        const parent = categories.find(item => item.id === current.parent);
        if (!parent) break;
        current = parent;
      }
    }
    return product.categoryIds.some(id => ids.has(id));
  };
  const grouped = new Map<number, Variant[]>();
  for (const variant of variants) { const list = grouped.get(variant.productId) ?? []; list.push(variant); grouped.set(variant.productId, list); }
  const items: CampaignItem[] = [];
  for (const product of data.products) {
    const text = plain(`${product.description} ${product.excerpt}`);
    const family = Object.keys(settings.families).find(key => key !== 'all' && belongs(product, settings.families[key].terms) && (key !== 'beds' || /ящик/i.test(`${text} ${product.descriptionHtml}`)));
    if (!family) continue;
    const summary = data.summaries.find(item => item.id === product.id)!;
    const productVariants = grouped.get(product.id) ?? [];
    const feature = text.split(/[.!?]/)[0].trim();
    items.push({ product: summary, family, measure: measure(product), feature: feature.length > 100 ? `${feature.slice(0,97)}…` : feature, mattress: /матрац.{0,20}(комплект|входить)/i.test(`${text} ${plain(product.descriptionHtml)}`), offers: offersOf(productVariants, product), variantCount: productVariants.length || (product.variable ? 0 : 1) });
  }
  return { ...data, settings, items, business };
});
