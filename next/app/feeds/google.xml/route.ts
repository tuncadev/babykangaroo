import { publishedCatalog } from '@/lib/catalog-export';
import { productUrl } from '@/lib/product-url';
import { absoluteUrl, site } from '@/lib/site';
import { snippet } from '@/lib/seo';
import type { Product } from '@/lib/homepage-types';
import type { Variant } from '@/lib/variants';

// Google Merchant Center product feed (RSS 2.0, g: namespace). Built on request from live data; retail prices only.
export const dynamic = 'force-dynamic';

const xml = (value: string) => value.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
const availability = (status: string) => (status === 'outofstock' ? 'out_of_stock' : status === 'onbackorder' ? 'backorder' : 'in_stock');
const attribute = (variant: Variant, pattern: RegExp) => variant.attributes.find((item) => pattern.test(item.name.toLowerCase()))?.value;

function item(product: Product, fields: { id: string; title: string; price: number; status: string; image: string; variant?: Variant }) {
  const images = [...new Set([fields.image, product.image, ...product.gallery].filter(Boolean))].map(absoluteUrl);
  const color = fields.variant && attribute(fields.variant, /колір|color/);
  const size = fields.variant && attribute(fields.variant, /розмір|size/);
  const tags: [string, string | undefined][] = [
    ['g:id', fields.id], ['g:title', snippet(fields.title, 150)],
    ['g:description', snippet(product.description || product.excerpt || `${product.name} — дитячі меблі ${site.brand}.`, 5000)],
    ['g:link', absoluteUrl(productUrl(product) + (fields.variant ? `?v=${fields.variant.id}` : ''))], ['g:image_link', images[0]],
    ['g:price', `${fields.price.toFixed(2)} ${site.currency}`], ['g:availability', availability(fields.status)],
    ['g:condition', 'new'], ['g:brand', site.brand], ['g:identifier_exists', 'no'],
    ['g:google_product_category', 'Furniture > Baby & Toddler Furniture'], ['g:product_type', product.categoryLabel || undefined],
    ['g:item_group_id', fields.variant ? String(product.id) : undefined], ['g:mpn', fields.variant?.sku || product.sku || undefined],
    ['g:color', color], ['g:size', size],
  ];
  const extra = images.slice(1, 11).map((src) => `<g:additional_image_link>${xml(src)}</g:additional_image_link>`).join('');
  return `<item>${tags.filter(([, value]) => value).map(([tag, value]) => `<${tag}>${xml(value!)}</${tag}>`).join('')}${extra}</item>`;
}

export async function GET() {
  const { products, variants } = await publishedCatalog();
  const items = products.flatMap((product) => {
    const own = variants.get(product.id) ?? [];
    if (product.variable && own.length) {
      return own.map((variant) => item(product, {
        id: variant.sku || `${product.id}-${variant.id}`, variant, price: variant.price, status: variant.stockStatus, image: variant.image,
        title: [product.name, ...variant.attributes.map((value) => value.value)].join(', '),
      }));
    }
    if (product.price === null) return [];
    return [item(product, { id: product.sku || String(product.id), title: product.name, price: product.price, status: product.stockStatus, image: product.image })];
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>${xml(site.name)}</title><link>${xml(absoluteUrl('/'))}</link><description>${xml(`${site.name} — ${site.tagline}`)}</description>${items.join('\n')}</channel></rss>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
