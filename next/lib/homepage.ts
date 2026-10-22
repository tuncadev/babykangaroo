import 'server-only';
import { createHash } from 'node:crypto';
import defaults from './homepage-defaults.json';
import type { Copy, Product, Selections, Category } from './homepage-types';
import { validPreview } from './preview';
import { CATALOG_REVALIDATE, CATALOG_TAG, wordpressHeaders } from './wordpress';
import { publicMedia } from './media';
import { accessibleDescriptionHtml } from './description-html';
import { isBuildPhase } from './build-phase';
import { logFailure } from './error-log';

const QUERY = `query BabyKangarooHomepage($preview: Boolean!) {
  babyKangarooHomepage(preview: $preview) {
    copy selections categories { id parent name slug url description image count homeCard homeStarred homeHidden modified } products {
      id name slug image imageAlt gallery price priceMax sku stockStatus modified variable draft category categoryIds categorySlugs categoryLabel description excerpt descriptionHtml
      attributes { name values }
    }
  }
}`;

export async function getHomepage(token?: string): Promise<{ copy: Copy; categories: Category[]; products: Product[]; selections: Selections; unavailable: boolean }> {
  if (isBuildPhase()) return { categories: [], copy: defaults, products: [], selections: {}, unavailable: true };
  const preview = validPreview(token);
  const body = JSON.stringify({ query: QUERY, variables: { preview } });
  const endpoint = new URL('/graphql', process.env.WORDPRESS_URL ?? 'https://wp.kangaroo.local');
  endpoint.searchParams.set('operation', createHash('sha256').update(body).digest('hex'));
  try {
    const response = await fetch(endpoint, {
      method: 'POST', body, headers: wordpressHeaders({ 'Content-Type': 'application/json', ...(preview ? { 'X-BabyKangaroo-Preview': token! } : {}) }),
      ...(preview ? { cache: 'no-store' as const } : { next: { revalidate: CATALOG_REVALIDATE, tags: [CATALOG_TAG] } }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`WordPress returned ${response.status}`);
    const result = await response.json();
    if (result.errors || !result.data?.babyKangarooHomepage) throw new Error('Homepage data unavailable');
    const data = result.data.babyKangarooHomepage;
    return publicMedia({ categories: categoryTree(data.categories), copy: { ...defaults, ...JSON.parse(data.copy) }, products: (data.products as Product[]).map((product) => ({ ...product, descriptionHtml: accessibleDescriptionHtml(product.descriptionHtml ?? '') })), selections: JSON.parse(data.selections), unavailable: false });
  } catch (error) {
    logFailure('homepage', error);
    // Editorial content remains available, but no invented catalog or prices.
    return { categories: [], copy: defaults, products: [], selections: {}, unavailable: true };
  }
}

function categoryTree(rows: Omit<Category, 'children'>[]): Category[] {
  const nodes = new Map(rows.map((row) => [row.id, { ...row, url: `/catalog/${encodeURIComponent(row.slug)}`, children: [] as Category[] }]));
  const roots: Category[] = [];
  for (const node of nodes.values()) {
    const parent = nodes.get(node.parent);
    if (parent) parent.children.push(node); else roots.push(node);
  }
  return roots;
}
