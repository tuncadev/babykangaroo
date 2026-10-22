import 'server-only';
import { cache } from 'react';
import { cookies, draftMode } from 'next/headers';
import { getHomepage } from './homepage';
import { isBuildPhase } from './build-phase';
import type { Product, ProductSummary } from './homepage-types';
import { PREVIEW_COOKIE, validPreview } from './preview';

/** The preview token, read only in draft mode (set by /api/preview) so ordinary pages stay static (ISR). */
export const previewToken = cache(async (): Promise<string | undefined> => {
  if (!(await draftMode()).isEnabled) return undefined;
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  return validPreview(token) ? token : undefined;
});

/** The product fields client components may receive; listed one by one so a new WordPress field never reaches the browser unnoticed. */
function summary(product: Product): ProductSummary {
  const { id, name, slug, image, imageAlt, price, variable, draft, category, categoryIds, categorySlugs, categoryLabel, description, attributes } = product;
  return { id, name, slug, image, imageAlt, price, variable, draft, category, categoryIds, categorySlugs, categoryLabel, description, attributes };
}

/** `products` is the full catalog for server code (schema, feeds); pass `summaries` to client components. */
export const getStorefrontData = cache(async () => {
  const token = await previewToken();
  const data = await getHomepage(token);
  return { ...data, summaries: data.products.map(summary), preview: !!token };
});

/**
 * Storefront data for pages that are useless without the catalog (product, category, /catalog). A WordPress outage
 * throws instead of rendering a page: ISR keeps serving the last good page, and a cold cache gets app/error.tsx with
 * status 500 (temporary for crawlers), never a cached 200 or 404. The build (no data by design) still renders its shell.
 */
export async function requireCatalog() {
  const data = await getStorefrontData();
  if (data.unavailable && !isBuildPhase()) throw new Error('Catalog unavailable');
  return data;
}
