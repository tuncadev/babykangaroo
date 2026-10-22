'use client';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import Icon from './Icon';

/** Opens the mobile catalogue menu in the header (Header listens for it). */
export const OPEN_MOBILE_MENU = 'bk:open-mobile-menu';
/** Shows (`detail: true`) or hides (`false`) the header search row on phones (Header listens for it). */
export const TOGGLE_MOBILE_SEARCH = 'bk:toggle-mobile-search';
/** Header → bottom bar: whether the catalogue menu / the phone search row is open (`detail: boolean`). */
export const MOBILE_MENU_STATE = 'bk:mobile-menu-state';
export const MOBILE_SEARCH_STATE = 'bk:mobile-search-state';
/** Phones: the header hides its menu button and search row; the bottom bar opens them (item 6.3). */
export const PHONE_QUERY = '(max-width: 600px)';
export const HEADER_SEARCH_ID = 'bk-header-search';

function useBroadcast(event: string) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = (e: Event) => setOpen((e as CustomEvent<boolean>).detail);
    window.addEventListener(event, update);
    return () => window.removeEventListener(event, update);
  }, [event]);
  return open;
}

function usePhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return phone;
}

/**
 * Bottom navigation on phones, after maruderm's MobileBottomNav (owner request 2026-10-16):
 * Головна, Категорії (the header's mobile catalogue), Пошук (the header search field) and Кошик (the cart drawer).
 * Under 600 px the header has no menu button and shows its search row only after Пошук (item 6.3), so both buttons
 * there carry aria-expanded/aria-controls.
 */
export default function MobileBottomNav() {
  const pathname = usePathname();
  const { cart, openCart } = useCommerce();
  const count = cart?.itemCount ?? 0;
  const phone = usePhone();
  const menu = useBroadcast(MOBILE_MENU_STATE);
  const search = useBroadcast(MOBILE_SEARCH_STATE);
  // A tap on Пошук blurs the open field before the click, and an empty field closes on blur; so the state is read
  // at pointerdown. Keyboard clicks (detail 0) use the current state.
  const openAtPointer = useRef(false);
  const toggleSearch = (event: MouseEvent<HTMLButtonElement>) => {
    const open = event.detail > 0 ? openAtPointer.current : search;
    window.dispatchEvent(new CustomEvent(TOGGLE_MOBILE_SEARCH, { detail: !open }));
  };
  return <nav className="mobile-bottom-nav" aria-label="Мобільна навігація">
    <div className="mobile-bottom-nav__list">
      <Link className={pathname === '/' ? 'is-active' : ''} href="/" aria-current={pathname === '/' ? 'page' : undefined}><Icon name="house" /><span>Головна</span></Link>
      <button type="button" aria-expanded={phone ? menu : undefined} aria-controls={phone ? 'bk-main-nav' : undefined} onClick={() => window.dispatchEvent(new Event(OPEN_MOBILE_MENU))}><Icon name="menu" /><span>Категорії</span></button>
      <button type="button" data-search-toggle aria-expanded={phone ? search : undefined} aria-controls={phone ? HEADER_SEARCH_ID : undefined} onPointerDown={() => { openAtPointer.current = search; }} onClick={toggleSearch}><Icon name="search" /><span>Пошук</span></button>
      <button type="button" className={pathname === '/cart' ? 'is-active' : ''} data-cart-button onClick={(event) => openCart(event.currentTarget)}>
        <span className="mobile-bottom-nav__cart-icon"><Icon name="shopping-bag" />{count > 0 && <span className="mobile-bottom-nav__count">{count}</span>}</span>
        <span>Кошик</span>
      </button>
    </div>
  </nav>;
}
