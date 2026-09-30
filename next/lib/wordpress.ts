import 'server-only';

export function wordpressRestUrl(path: string): URL {
  const url = new URL('/index.php', process.env.WORDPRESS_URL ?? 'https://wp.kangaroo.local');
  url.searchParams.set('rest_route', path);
  return url;
}

export async function wordpressFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(wordpressRestUrl(path), { ...init, next: { revalidate: 60, ...(init?.next ?? {}) } });
  if (!response.ok) throw new Error(`WordPress request failed: ${response.status}`);
  return response.json() as Promise<T>;
}
