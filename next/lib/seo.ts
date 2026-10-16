import type { Metadata } from 'next';
import { site } from './site';

/** Default share image (app/opengraph-image.jpg), used when a page has no photo of its own. */
const DEFAULT_IMAGE = '/opengraph-image.jpg';

/** Plain text cut to a search-snippet length on a word boundary. */
export function snippet(text: string, max = 160): string {
  const plain = text.replace(/\s+/g, ' ').trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).replace(/[\s,.;:–—-]+$/, '')}…`;
}

type PageSeo = { title: string; description?: string; path: string; image?: string; type?: 'website' | 'article'; noindex?: boolean };

/**
 * Metadata for an indexable page: canonical URL, Open Graph and Twitter card (relative URLs resolve against
 * metadataBase in app/layout.tsx). It never sets `index: true`, so the site-wide indexing switch in the layout
 * still decides; `noindex` only adds a block.
 */
export function pageMetadata({ title, description, path, image, type = 'website', noindex }: PageSeo): Metadata {
  const text = description ? snippet(description) : undefined;
  const images = [image || DEFAULT_IMAGE];
  return {
    title, description: text,
    alternates: { canonical: path },
    openGraph: { type, url: path, title, description: text, siteName: site.name, locale: site.locale, images },
    twitter: { card: 'summary_large_image', title, description: text, images },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
