import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  redirects: async () => [
    { source: '/index.html', destination: '/', permanent: true },
    ...['product', 'catalog-1', 'catalog-2', 'catalog-3', 'about', 'contacts', 'faq', 'delivery-and-returns', 'payment-info', 'public-offer', 'payment-delivery', 'returns-exchanges', 'warranty', 'privacy-policy', 'cookies-policy', 'seller-contacts', 'product-section-templates-responsive', 'cta-templates', '404'].map((page) => ({ source: `/${page}.html`, destination: `/${page}`, permanent: true })),
  ],
  // Local HTTPS proxy (config/nginx/kangaroo.local.conf) in front of `next dev`.
  allowedDevOrigins: ["kangaroo.local"],
  output: "standalone",
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
  images: { formats: ["image/avif", "image/webp"] },
};

export default nextConfig;
