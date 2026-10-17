import type { Copy, ProductSummary } from '@/lib/homepage-types';
import ProductCard from '@/components/storefront/ProductCard';
import Icon from '@/components/storefront/Icon';
export function Fan({ c, products }: { c: Copy; products: ProductSummary[] }) {
  if (!products.length) return null;
  return <section className="bk-template bk-template--fan"><div className="bk-shell"><header className="bk-template__heading bk-template__heading--center"><span>{c['fan.eyebrow']}</span><h2>{c['fan.heading']}<br /><em>{c['fan.emphasis']}</em></h2></header><div className="bk-fan">{products.map((product) => <ProductCard key={product.id} product={product} variant="fan" />)}</div></div></section>;
}
export function Editorial({ c, products }: { c: Copy; products: ProductSummary[] }) {
  if (!products.length) return null;
  return <section className="bk-template bk-template--editorial"><div className="bk-shell bk-editorial"><div className="bk-editorial__copy"><span>{c['editorial.eyebrow']}</span><h2>{c['editorial.heading']}<br /><em>{c['editorial.emphasis']}</em></h2><p>{c['editorial.description']}</p><a className="bk-button bk-button--dark" href="#collection" data-category-link="all">{c['editorial.button']} <Icon name="arrow-up-right" /></a></div><div className="bk-editorial__products">{products.map((product) => <ProductCard key={product.id} product={product} variant="editorial" />)}</div></div></section>;
}
