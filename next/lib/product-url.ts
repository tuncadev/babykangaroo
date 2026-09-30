export function productUrl(product: { slug: string }) { return `/product/${encodeURIComponent(product.slug)}`; }
