import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  rewrites: async () => ({ beforeFiles: [{
    source: '/product/:slug',
    has: [{ type: 'query', key: 'v', value: '(?<variantId>[1-9][0-9]{0,9})' }],
    destination: '/product/:slug/variant/:variantId',
  }], afterFiles: [], fallback: [] }),
  redirects: async () => [
    { source: '/index.html', destination: '/', permanent: true },
    // The three catalogue design variants became one /catalog (owner choice 2026-10-16); query filters carry over.
    { source: '/catalog-:variant(1|2|3){.html}?', destination: '/catalog', permanent: true },
    ...['product', 'about', 'contacts', 'faq', 'delivery-and-returns', 'payment-info', 'product-section-templates-responsive', 'cta-templates', '404'].map((page) => ({ source: `/${page}.html`, destination: `/${page}`, permanent: true })),
    // «Зв'яжіться з нами» lives at /contacts (approved design html/contact-4.html, 2026-10-18).
    { source: '/:page(contact|contact-us|contact-4|kontakty|zvorotnii-zviazok){.html}?', destination: '/contacts', permanent: true },
    // Bank details for transfers live at /rekvizyty (as on maruderm, 2026-10-23); the query (order, amount) carries over.
    { source: '/:page(rekvizity|rekvizyti|rekvisity|requisites|bank-details|payment-details){.html}?', destination: '/rekvizyty', permanent: true },
    // The seven legal documents became tabs of one /legal page (owner choice 2026-10-17).
    ...['public-offer', 'payment-delivery', 'returns-exchanges', 'warranty', 'privacy-policy', 'cookies-policy', 'seller-contacts'].map((slug) => ({ source: `/${slug}{.html}?`, destination: `/legal#${slug}`, permanent: true })),
  ],
  // Local HTTPS proxy (config/nginx/kangaroo.local.conf) in front of `next dev`.
  allowedDevOrigins: ["kangaroo.local"],
  // /_next/static is content-hashed and already immutable; these public files keep stable names.
  headers: async () => [
    // Security headers on every response. Nothing embeds the storefront: payments are top-level
    // redirects to the provider's hosted page and the WordPress preview opens in a new tab.
    // HSTS has no includeSubDomains yet: wp. and the other subdomains must be checked first.
    // CSP carries only frame-ancestors; X-Frame-Options covers older browsers.
    {
      source: '/:path*',
      headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self)' },
      ],
    },
    // Public but never indexed: the bank details page carries per-order links.
    { source: '/rekvizyty', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    // Font files are replaced under a new name, never edited in place.
    { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    { source: '/images/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
    { source: '/icons/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
  ],
  output: "standalone",
  // Share cards (lib/share-image.tsx) read their TTF fonts from disk; the standalone build must carry them.
  outputFileTracingIncludes: { "/og/**": ["./assets/og/*.ttf"] },
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  // Resized product photos for lib/image.ts. WebP only: AVIF encoding is too slow for the shared host's CPU.
  // Results are cached on disk for 30 days (uploads never change under the same name).
  images: {
    formats: ["image/webp"],
    localPatterns: [{ pathname: '/media/**', search: '' }, { pathname: '/images/**', search: '' }],
    deviceSizes: [640, 828, 1080, 1200, 1920],
    imageSizes: [96, 160, 256, 320, 384],
    qualities: [75],
    minimumCacheTTL: 2592000,
  },
};

export default nextConfig;
