'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useCommerce } from './CommerceProvider';
import { useStorefront } from '@/components/storefront/Storefront';
import ProductCard from '@/components/storefront/ProductCard';
import Icon from '@/components/storefront/Icon';
export default function WishlistView() {
  const { favorites, favoritesReady, toggleFavorite, clearFavorites, wishlistError } = useCommerce();
  const { products } = useStorefront();
  const [confirm, setConfirm] = useState(false);
  const visible = products.filter((product) => favorites.includes(product.id));
  const missing = favorites.filter((id) => !products.some((product) => product.id === id));
  return <div className="bk-wishlist">
    <p className="bk-wishlist__intro">Збережіть меблі, які сподобалися, і поверніться до вибору пізніше.</p>
    {wishlistError && <p className="commerce-error" role="status">{wishlistError}</p>}
    {!favoritesReady ? <p role="status">Завантажуємо обране…</p> : !favorites.length ? <div className="cart-empty"><Icon name="heart" /><h2>Ваші улюбленці ще попереду</h2><p>Натисніть сердечко біля меблів, які вам сподобалися.</p><Link href="/#collection" className="button button-dark">Переглянути меблі <Icon name="arrow-right" /></Link></div> : <><h2 className="sr-only">Збережені товари ({visible.length})</h2><div className="product-grid">{visible.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      {missing.map((id) => <div className="bk-wishlist__missing" key={id}><p>Збережений товар №{id} зараз недоступний.</p><button onClick={() => toggleFavorite(id)}>Прибрати з обраного</button></div>)}
      <div className="bk-cart__clear">{confirm ? <><span>Прибрати всі товари з обраного?</span><button onClick={() => { clearFavorites(); setConfirm(false); }}>Так, очистити</button><button onClick={() => setConfirm(false)}>Залишити</button></> : <button onClick={() => setConfirm(true)}>Очистити обране</button>}</div>
    </>}
  </div>;
}
