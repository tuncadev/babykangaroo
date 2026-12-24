import { publishedCatalog } from '@/lib/catalog-export';
import { productUrl } from '@/lib/product-url';
import { absoluteUrl, site } from '@/lib/site';
import { snippet } from '@/lib/seo';
import type { Product } from '@/lib/homepage-types';
import type { Variant } from '@/lib/variants';
import { variantImages, variantMediaComplete } from '@/lib/variant-images';

// Google Merchant Center product feed (RSS 2.0, g: namespace). Built on request from live data; retail prices only.
export const dynamic = 'force-dynamic';

const xml = (value: string) => value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
const availability = (status: string) => (status === 'outofstock' ? 'out_of_stock' : status === 'onbackorder' ? 'backorder' : 'in_stock');
const attribute = (variant: Variant, pattern: RegExp) => variant.attributes.find((item) => pattern.test(item.name.toLowerCase()))?.value;

/** Emit repeated name/value pairs only when every offer is distinguishable by the same names. */
function groupOptions(variants: Variant[]): Map<number, { name: string; value: string }[]> | null {
  const rows = new Map<number, { name: string; value: string }[]>();
  const combinations = new Set<string>();
  let names: string | undefined;
  for (const variant of variants) {
    const pairs = variant.attributes.map(({ name, value }) => ({ name: name.trim(), value: value.trim() }))
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    const keys = pairs.map(({ name }) => name);
    if (!pairs.length || pairs.length > 30 || new Set(keys).size !== pairs.length
      || pairs.some(({ name, value }) => !name || !value || name.length > 250 || value.length > 250)) return null;
    const signature = JSON.stringify(keys);
    if (names !== undefined && names !== signature) return null;
    names = signature;
    const combination = JSON.stringify(pairs.map(({ value }) => value));
    if (combinations.has(combination) || rows.has(variant.id)) return null;
    combinations.add(combination);
    rows.set(variant.id, pairs);
  }
  return rows;
}

function item(product: Product, fields: { id: string; title: string; price: number; status: string; image: string; variant?: Variant; options?: { name: string; value: string }[] }) {
  const images = (fields.variant ? variantImages(fields.variant) : [...new Set([fields.image, product.image, ...product.gallery].filter(Boolean))]).map(absoluteUrl);
  const color = fields.variant && attribute(fields.variant, /колір|color/);
  const size = fields.variant && attribute(fields.variant, /розмір|size/);
  const path = productUrl(product) + (fields.variant ? `?v=${fields.variant.id}` : '');
  const tags: [string, string | undefined][] = [
    ['g:id', fields.id], ['g:title', snippet(fields.title, 150)],
    ['g:description', snippet(product.description || product.excerpt || `${product.name} — дитячі меблі ${site.brand}.`, 5000)],
    ['g:link', absoluteUrl(path)], ['g:image_link', images[0]],
    ['g:price', `${fields.price.toFixed(2)} ${site.currency}`], ['g:availability', availability(fields.status)],
    ['g:condition', 'new'], ['g:brand', site.brand], ['g:identifier_exists', 'no'],
    ['g:google_product_category', 'Furniture > Baby & Toddler Furniture'], ['g:product_type', product.categoryLabel || undefined],
    ['g:item_group_id', fields.variant ? String(product.id) : undefined],
    ['g:item_group_title', fields.options?.length ? snippet(product.name, 150) : undefined], ['g:mpn', fields.variant?.sku || product.sku || undefined],
    ['g:color', color], ['g:size', size],
  ];
  const extra = images.slice(1, 11).map((src) => `<g:additional_image_link>${xml(src)}</g:additional_image_link>`).join('');
  const options = (fields.options ?? []).map(({ name, value }) => `<g:variant_option><g:name>${xml(name)}</g:name><g:value>${xml(value)}</g:value></g:variant_option>`).join('');
  return `<item>${tags.filter(([, value]) => value).map(([tag, value]) => `<${tag}>${xml(value!)}</${tag}>`).join('')}${extra}${options}</item>`;
}

export async function GET() {
  const catalog = await publishedCatalog({ requireVariants: true }).catch(() => null);
  const unavailable = () => new Response('Catalog temporarily unavailable', {
    status: 503, headers: { 'Cache-Control': 'no-store' },
  });
  if (!catalog) return unavailable();
  const { products, variants } = catalog;
  // A priced variable parent has at least one priced choice in the catalog snapshot.
  // A missing group indicates an inconsistent read, not a successful feed replacement.
  if (products.some((product) => product.variable && product.price !== null && !variants.get(product.id)?.length)) return unavailable();
  if (products.some((product) => product.variable && !variantMediaComplete(variants.get(product.id) ?? []))) return unavailable();
  const items = products.flatMap((product) => {
    const own = variants.get(product.id) ?? [];
    if (product.variable) {
      const options = groupOptions(own);
      return own.map((variant) => item(product, {
        id: variant.sku || `${product.id}-${variant.id}`, variant, options: options?.get(variant.id), price: variant.price, status: variant.stockStatus, image: variant.image,
        title: [product.name, ...variant.attributes.map((value) => value.value)].join(', '),
      }));
    }
    if (product.price === null) return [];
    return [item(product, { id: product.sku || String(product.id), title: product.name, price: product.price, status: product.stockStatus, image: product.image })];
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${xml(site.name)}</title><link>${xml(absoluteUrl('/'))}</link><description>${xml(`${site.name} — ${site.tagline}`)}</description>${items.join('\n')}</channel></rss>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
