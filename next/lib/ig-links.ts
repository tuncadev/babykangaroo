import 'server-only';
import { wordpressFetch } from './wordpress';

/** Tiles of /ig, edited in wp-admin → Product Analytics → «Instagram /ig» (GET babykangaroo/v1/ig-links). */
export type IgLink = { title: string; path: string; content: string; image: string };

export async function getIgLinks(): Promise<IgLink[]> {
  try {
    return (await wordpressFetch<{ links: IgLink[] }>('/babykangaroo/v1/ig-links')).links ?? [];
  } catch {
    return [];
  }
}

/** The tile's shop page tagged so the visit, cart and order count for that post (lib/traffic-sources.ts). */
export function igHref(link: IgLink): string {
  const params = new URLSearchParams({ utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'ig-bio', utm_content: link.content });
  return `${link.path}?${params}`;
}
