import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import ProductCard from '@/components/storefront/ProductCard';
import Icon from '@/components/storefront/Icon';
import { getStorefrontData } from '@/lib/storefront-data';
export default async function NotFoundPage() {
  const { products } = await getStorefrontData();
  return <StorefrontShell><main id="main"><section className="section error-hero container"><div className="error-hero-copy"><span className="eyebrow">ТУТ НІЧОГО НЕМАЄ</span><p className="error-code" aria-hidden="true">404</p><h1>Здається, ця сторінка ще спить<span className="red-dot">.</span></h1><p className="error-description">Посилання могло застаріти або адреса змінилася. Повернімося туди, де точно є затишні меблі для дитячої.</p><div className="error-actions"><Link className="button button-dark" href="/catalog-1">До каталогу <Icon name="arrow-right" /></Link><Link className="text-link" href="/">На головну</Link></div></div><div className="error-art" aria-hidden="true"><Icon name="moon-star" /><span>Ще п’ять<br />хвилиночок…</span><Icon name="cloud-moon" /></div></section>{products.length > 0 && <section className="section error-recommended container"><div className="section-heading"><div><span className="eyebrow">МОЖЛИВО, ВИ ШУКАЛИ ЦЕ</span><h2>Рекомендовані меблі<span className="red-dot">.</span></h2></div><Link className="text-link" href="/catalog-1">Переглянути каталог <Icon name="arrow-up-right" /></Link></div><div className="product-grid">{products.slice(0, 4).map((product) => <ProductCard key={product.id} product={product} />)}</div></section>}</main></StorefrontShell>;
}
