'use client';
import { useState } from 'react';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import AccountWishlist, { FavoriteTotal } from './AccountWishlist';

/** html/src/components/account/wishlist.ejs: the synced favourites with «Усе до кошика». */
export default function WishlistPanel() {
  const { favorites, wishlistError, refresh, openCart } = useCommerce();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function allToCart() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/account/wishlist/cart', { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не вдалося додати обране до кошика.');
      await refresh();
      if (data.added) openCart();
      const notes = [
        data.added ? `Додали до кошика: ${data.added}.` : '',
        data.needsChoice?.length ? `Оберіть розмір і колір на сторінці товару: ${data.needsChoice.join(', ')}.` : '',
        data.skipped?.length ? `Зараз недоступно: ${data.skipped.join(', ')}.` : '',
      ].filter(Boolean);
      setMessage(notes.join(' ') || 'Немає товарів, які можна додати.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Не вдалося додати обране до кошика.');
    } finally {
      setBusy(false);
    }
  }
  return <div className="account-wishlist">
    <div className="account-wishlist-bar"><p><b><FavoriteTotal /></b> у вашому обраному. Збережене синхронізується між пристроями, коли ви в кабінеті.</p><button className="order-action" type="button" onClick={allToCart} disabled={busy || !favorites.length}><Icon name="shopping-bag" /> Усе до кошика</button></div>
    {(message || wishlistError) && <p className="commerce-error" role="status">{message || wishlistError}</p>}
    <h2 className="sr-only">Збережені товари</h2>
    <AccountWishlist />
  </div>;
}
