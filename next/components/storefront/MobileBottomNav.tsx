'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import Icon from './Icon';

/** Opens the mobile catalogue menu in the header (Header listens for it). */
export const OPEN_MOBILE_MENU = 'bk:open-mobile-menu';

/**
 * Bottom navigation on phones, after maruderm's MobileBottomNav (owner request 2026-10-16):
 * Головна, Категорії (the header's mobile catalogue), Пошук (the header search field) and Кошик (the cart drawer).
 */
export default function MobileBottomNav() {
  const pathname = usePathname();
  const { cart, openCart } = useCommerce();
  const count = cart?.itemCount ?? 0;
  const search = () => {
    const input = document.querySelector<HTMLInputElement>('.site-header input[name="search"]');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    input?.focus({ preventScroll: true });
  };
  return <nav className="mobile-bottom-nav" aria-label="Мобільна навігація">
    <div className="mobile-bottom-nav__list">
      <Link className={pathname === '/' ? 'is-active' : ''} href="/" aria-current={pathname === '/' ? 'page' : undefined}><Icon name="house" /><span>Головна</span></Link>
      <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_MOBILE_MENU))}><Icon name="menu" /><span>Категорії</span></button>
      <button type="button" onClick={search}><Icon name="search" /><span>Пошук</span></button>
      <button type="button" className={pathname === '/cart' ? 'is-active' : ''} data-cart-button onClick={(event) => openCart(event.currentTarget)}>
        <span className="mobile-bottom-nav__cart-icon"><Icon name="shopping-bag" />{count > 0 && <span className="mobile-bottom-nav__count">{count}</span>}</span>
        <span>Кошик</span>
      </button>
    </div>
  </nav>;
}
