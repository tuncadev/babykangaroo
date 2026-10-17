import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects: async () => [
    { source: '/index.html', destination: '/', permanent: true },
    // The three catalogue design variants became one /catalog (owner choice 2026-10-16); query filters carry over.
    { source: '/catalog-:variant(1|2|3){.html}?', destination: '/catalog', permanent: true },
    ...['product', 'about', 'contacts', 'faq', 'delivery-and-returns', 'payment-info', 'product-section-templates-responsive', 'cta-templates', '404'].map((page) => ({ source: `/${page}.html`, destination: `/${page}`, permanent: true })),
    // The seven legal documents became tabs of one /legal page (owner choice 2026-10-17).
    ...['public-offer', 'payment-delivery', 'returns-exchanges', 'warranty', 'privacy-policy', 'cookies-policy', 'seller-contacts'].map((slug) => ({ source: `/${slug}{.html}?`, destination: `/legal#${slug}`, permanent: true })),
  ],
  // Local HTTPS proxy (config/nginx/kangaroo.local.conf) in front of `next dev`.
  allowedDevOrigins: ["kangaroo.local"],
  // /_next/static is content-hashed and already immutable; these public files keep stable names.
  headers: async () => [
    { source: '/fonts/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }] },
    { source: '/images/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' }] },
  ],
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  images: { formats: ["image/avif", "image/webp"] },
};

export default nextConfig;
