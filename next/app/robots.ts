import type { MetadataRoute } from 'next';
import { indexingAllowed } from '@/lib/indexing';

// Read at request time, so switching STOREFRONT_INDEXING needs no new build.
export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return indexingAllowed()
    ? { rules: { userAgent: '*', allow: '/', disallow: ['/account', '/cart', '/checkout', '/api/'] } }
    : { rules: { userAgent: '*', disallow: '/' } };
}
