'use client';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { useStorefront } from '@/components/storefront/Storefront';
import ProductCard from '@/components/storefront/ProductCard';
import Icon from '@/components/storefront/Icon';

/** Number of saved favourites, for the overview counters. */
export function FavoriteTotal() {
  return <>{useCommerce().favorites.length}</>;
}

/** Saved favourites as product cards (the overview strip shows the first few), with the reference's empty state. */
export default function AccountWishlist({ limit }: { limit?: number }) {
  const inline = limit !== undefined; // the overview strip; the wishlist page uses the full empty state
  const { favorites, favoritesReady } = useCommerce();
  const { products } = useStorefront();
  const saved = products.filter((product) => favorites.includes(product.id)).slice(0, limit);
  if (!favoritesReady) return <p role="status">Завантажуємо обране…</p>;
  if (saved.length) return <div className="product-grid account-product-grid">{saved.map((product) => <ProductCard key={product.id} product={product} />)}</div>;
  const text = <><h3>Тут житимуть улюбленці</h3><p>Натискайте сердечко біля меблів у каталозі — вони збережуться {inline ? 'у вашому кабінеті' : 'тут'}.</p></>;
  return <div className={`account-empty${inline ? ' account-empty--inline' : ''}`}>
    <Icon name="heart" />
    {inline ? <div>{text}</div> : text}
    <Link className="button button-dark" href="/catalog-1">До каталогу <Icon name="arrow-right" /></Link>
  </div>;
}
