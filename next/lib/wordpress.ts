import 'server-only';
import { isBuildPhase } from './build-phase';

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

export async function wordpressFetch<T>(path: string, init?: RequestInit): Promise<T> {
  if (isBuildPhase()) throw new Error('WordPress is not queried during the build');
  const response = await fetch(wordpressRestUrl(path), { ...init, headers: wordpressHeaders(init?.headers), next: { revalidate: 60, ...(init?.next ?? {}) } });
  if (!response.ok) throw new Error(`WordPress request failed: ${response.status}`);
  return response.json() as Promise<T>;
}
