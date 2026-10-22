import type { Metadata } from 'next';
import { site } from './site';

/** Size of every share image: the default one and the generated product and category cards (lib/share-image.tsx). */
export const SHARE_SIZE = { width: 1200, height: 630 } as const;

/** An Open Graph / Twitter image with the size and alt text preview clients ask for. */
export type ShareImage = { url: string; width: number; height: number; alt: string };

/** Default share image (app/opengraph-image.jpg; its alt text repeats app/opengraph-image.alt.txt). */
export const DEFAULT_SHARE_IMAGE: ShareImage = { url: '/opengraph-image.jpg', ...SHARE_SIZE, alt: 'BabyKangaroo — дитяча кімната Viorina Deko' };

/** Plain text cut to a search-snippet length on a word boundary. */
export function snippet(text: string, max = 160): string {
  const plain = text.replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.;:–—-]+$/, '')}…`;
}

type PageSeo = { title: string; description?: string; path: string; image?: ShareImage; type?: 'website' | 'article'; noindex?: boolean };

/**
 * Metadata for an indexable page: canonical URL, Open Graph and Twitter card with one share image, its size and alt
 * (relative URLs resolve against metadataBase in app/layout.tsx). It never sets `index: true`, so the site-wide
 * indexing switch in the layout still decides; `noindex` only adds a block.
 */
export function pageMetadata({ title, description, path, image, type = 'website', noindex }: PageSeo): Metadata {
  const text = description ? snippet(description) : undefined;
  const images = [image ?? DEFAULT_SHARE_IMAGE];
  return {
    title, description: text,
    alternates: { canonical: path },
    openGraph: { type, url: path, title, description: text, siteName: site.name, locale: site.locale, images },
    twitter: { card: 'summary_large_image', title, description: text, images },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
