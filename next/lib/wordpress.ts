import 'server-only';
import { isBuildPhase } from './build-phase';
import { logFailure } from './error-log';

/**
 * Catalog data (products, prices, categories, homepage settings, «Дані магазину») is cached for 10 minutes under
 * this tag. WordPress asks for a refresh through /api/revalidate as soon as it changes (theme module
 * Revalidation), so the period is only the fallback for changes made outside WordPress hooks.
 */
export const CATALOG_TAG = 'catalog';
export const CATALOG_REVALIDATE = 600;

export function wordpressRestUrl(path: string): URL {
  const url = new URL('/index.php', process.env.WORDPRESS_URL ?? 'https://wp.kangaroo.local');
  url.searchParams.set('rest_route', path);
  return url;
}

/** Server-to-server headers; adds HTTP Basic credentials when WordPress is password-protected. */
export function wordpressHeaders(headers?: HeadersInit): Headers {
  const result = new Headers(headers);
  const credentials = process.env.WORDPRESS_BASIC_AUTH;
  if (credentials) result.set('Authorization', `Basic ${Buffer.from(credentials).toString('base64')}`);
  return result;
}

/** fetch() to WordPress that records unreachable WordPress and 5xx answers in the error log; 4xx answers are the visitor's own. */
export async function wordpressResponse(url: URL, init?: RequestInit): Promise<Response> {
  const source = `wordpress ${url.searchParams.get('rest_route') ?? url.pathname}`;
  try {
    const response = await fetch(url, init);
    if (response.status >= 500) logFailure(source, `WordPress returned ${response.status}`);
    return response;
  } catch (error) { logFailure(source, error); throw error; }
}

export async function wordpressFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (isBuildPhase()) throw new Error('WordPress is not queried during the build');
  const response = await wordpressResponse(wordpressRestUrl(path), { ...init, headers: wordpressHeaders(init?.headers), next: { revalidate: CATALOG_REVALIDATE, tags: [CATALOG_TAG], ...(init?.next ?? {}) } });
  if (!response.ok) throw new Error(`WordPress request failed: ${response.status}`);
  return response.json() as Promise<T>;
}
