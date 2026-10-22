'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import MegaMenu from '@/components/storefront/MegaMenu';
import { FavoritesCount } from "@/components/storefront/Storefront";
import Icon from "@/components/storefront/Icon";
import HeaderSearch from "@/components/storefront/HeaderSearch";
import { BrandMark } from "@/components/storefront/BrandMark";
import { OPEN_MOBILE_MENU } from "@/components/storefront/MobileBottomNav";
import type { Copy, Category } from "@/lib/homepage-types";
import { plural } from "@/lib/account-types";

/**
 * «Кошик, 2 товари» — the button's name. It starts with the visible label and keeps the visible
 * badge digit right after it (the label sits before the badge in the DOM), so the name contains
 * the visible text in order (WCAG 2.5.3 Label in Name), also when the label is hidden on narrow screens.
 */
const countLabel = (label: string, count: number) => `${label}, ${count} ${plural(count, ['товар', 'товари', 'товарів'])}`;

export default function Header({ c, categories }: { c: Copy; categories: Category[] }) {
  const { cart, openCart, session, favorites } = useCommerce();
  const cartCount = cart?.itemCount ?? 0;
  // Pages are static (ISR), so the sign-in state is known only once the browser has asked /api/account.
  const signedIn = session === true;
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  // «Категорії» in the mobile bottom bar opens the same catalogue menu.
  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener(OPEN_MOBILE_MENU, open);
    return () => window.removeEventListener(OPEN_MOBILE_MENU, open);
  }, []);
  return <>
<aside className="announcement" aria-label="Оголошення"><span>{c["header.1"]}</span><span className="announcement-end">{c["header.2"]}<Icon name="sparkles" /></span></aside>
<header className="site-header">
<div className="header-main container">
<a href="/" className="brand brand--mark"><BrandMark /><span className="brand-text"><div id="logo">{c["header.3"]}<span>{c["header.4"]}</span></div><span id="sublogo">{c["header.5"]}</span></span></a>
<HeaderSearch placeholder={c["header.6"]} />
<div className="header-actions">{signedIn
  ? <Link className="header-action is-signed-in" href="/account" aria-label="Особистий кабінет (ви увійшли)"><span className="action-icon"><Icon name="user-round-check" /></span><span className="action-label">Кабінет</span></Link>
  : <Link className="header-action" href="/account/login" aria-label="Увійти або зареєструватися"><span className="action-icon"><Icon name="user-round" /></span><span className="action-label">Увійти</span></Link>}<button className="header-action" data-panel="favorites" aria-haspopup="dialog" aria-label={countLabel(c["header.8"], favorites.length)}><span className="action-label">{c["header.8"]}</span> <span className="action-icon"><Icon name="heart" /><FavoritesCount /></span></button><button className="header-action" data-cart-button onClick={(event) => openCart(event.currentTarget)} aria-haspopup="dialog" aria-label={countLabel(c["header.10"], cartCount)}><span className="action-label">{c["header.10"]}</span> <span className="action-icon"><Icon name="shopping-bag" /><b aria-hidden="true">{cartCount}</b></span></button>{categories.length > 0 && <button ref={toggle} className="bk-menu-toggle" aria-label="Відкрити каталог" aria-expanded={mobileOpen} aria-controls="bk-main-nav" onClick={() => setMobileOpen(!mobileOpen)}><Icon name="menu" /></button>}</div>
</div>
<MegaMenu categories={categories} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
</header>

  </>;
}
