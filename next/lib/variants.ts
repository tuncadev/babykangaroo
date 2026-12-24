import 'server-only';
import { createHash } from 'node:crypto';
import { CATALOG_REVALIDATE, CATALOG_TAG, wordpressHeaders } from './wordpress';
import { publicMedia } from './media';
import { isBuildPhase } from './build-phase';
import { logFailure } from './error-log';

/** A published variation with public data only, for structured data and product feeds (never sent with the homepage data). */
export type Variant = {
  id: number; productId: number; sku: string; price: number; stockStatus: string; image: string; gallery: string[];
  attributes: { name: string; value: string }[];
};

const QUERY = `query BabyKangarooVariants($productId: Int) {
  babyKangarooVariants(productId: $productId) { id productId sku price stockStatus image gallery attributes { name value } }
}`;

/** Variations of one product, or of every published variable product when no ID is given. Optional consumers may degrade to empty. */
export async function getVariants(productId?: number, { required = false } = {}): Promise<Variant[]> {
  if (isBuildPhase()) {
    if (required) throw new Error('Variant data unavailable during build');
    return [];
  }
  const body = JSON.stringify({ query: QUERY, variables: { productId: productId ?? null } });
  const endpoint = new URL('/graphql', process.env.WORDPRESS_URL ?? 'https://wp.kangaroo.local');
  endpoint.searchParams.set('operation', createHash('sha256').update(body).digest('hex'));
  try {
    const response = await fetch(endpoint, {
      method: 'POST', body, headers: wordpressHeaders({ 'Content-Type': 'application/json' }),
      next: { revalidate: CATALOG_REVALIDATE, tags: [CATALOG_TAG] }, signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`WordPress returned ${response.status}`);
    const result = await response.json();
    if (result.errors || !Array.isArray(result.data?.babyKangarooVariants)) throw new Error('Variant data unavailable');
    return publicMedia(result.data.babyKangarooVariants as Variant[]);
  } catch (error) {
    logFailure('variants', error);
    if (required) throw new Error('Variant data unavailable');
    return [];
  }
}
