import { money, type Category, type Product } from './homepage-types';
import { productSeoName } from './product-seo';
import { plural } from './account-types';
import { site } from './site';
import { SHARE_SIZE, type ShareImage } from './seo';

/**
 * What the share cards (lib/share-image.tsx, routes app/og/…) show, and the matching og:image entries for page metadata.
 * The card URL ends in .jpg: /og/product/<slug>.jpg, /og/category/<slug>.jpg.
 */
export type ShareCardData = { title: string; kicker?: string; price?: string; note?: string; photo?: string };

const KICKER = `Дитячі меблі ${site.brand}`;

function productPrice(product: Product): string | undefined {
  if (product.price === null) return undefined;
  const range = product.variable && product.priceMax !== null && product.priceMax > product.price;
  return `${range ? 'від ' : ''}${money(product.price)}`;
}

export function productShareCard(product: Product): ShareCardData {
  return { title: productSeoName(product), kicker: KICKER, price: productPrice(product), note: 'Безкоштовна доставка', photo: product.image || undefined };
}

export function productShareImage(product: Product): ShareImage {
  const price = productPrice(product);
  return { url: `/og/product/${product.slug}.jpg`, ...SHARE_SIZE, alt: `${productSeoName(product)}${price ? ` — ${price}` : ''} | ${site.name}` };
}

/** Lowest price among the category's published products, if any has one. */
function lowestPrice(products: Product[]): number | undefined {
  const prices = products.map((product) => product.price).filter((price): price is number => price !== null);
  return prices.length ? Math.min(...prices) : undefined;
}

export function categoryShareCard(category: Category, label: string, count: number, products: Product[]): ShareCardData {
  const low = lowestPrice(products);
  return {
    title: label, kicker: KICKER, price: low === undefined ? undefined : `від ${money(low)}`,
    note: count ? `${count} ${plural(count, ['модель', 'моделі', 'моделей'])}` : undefined, photo: category.image || undefined,
  };
}

export function categoryShareImage(category: Category, label: string): ShareImage {
  return { url: `/og/category/${category.slug}.jpg`, ...SHARE_SIZE, alt: `${label} — дитячі меблі ${site.brand} | ${site.name}` };
}

/** Slug from a share route's file segment («space-0507.jpg» → «space-0507»); undefined for anything else. */
export function shareSlug(file: string): string | undefined {
  return file.endsWith('.jpg') ? file.slice(0, -4) : undefined;
}

/** True when a stored slug (possibly percent-encoded) names the requested one (possibly decoded). */
export function sameSlug(stored: string, requested: string): boolean {
  const decode = (value: string) => { try { return decodeURIComponent(value); } catch { return value; } };
  return stored === requested || decode(stored) === decode(requested);
}
