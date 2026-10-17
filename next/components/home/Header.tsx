'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import MegaMenu from '@/components/storefront/MegaMenu';
import { FavoritesCount } from "@/components/storefront/Storefront";
import Icon from "@/components/storefront/Icon";
import HeaderSearch from "@/components/storefront/HeaderSearch";
import { OPEN_MOBILE_MENU } from "@/components/storefront/MobileBottomNav";
import type { Copy, Category } from "@/lib/homepage-types";

export default function Header({ c, categories, hasSession = false }: { c: Copy; categories: Category[]; hasSession?: boolean }) {
  const { cart, openCart, session } = useCommerce();
  const signedIn = session ?? hasSession;
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  // «Категорії» in the mobile bottom bar opens the same catalogue menu.
  useEffect(() => {
    const open = () => setMobileOpen(true);
    window.addEventListener(OPEN_MOBILE_MENU, open);
    return () => window.removeEventListener(OPEN_MOBILE_MENU, open);
  }, []);
  return <>
<div className="announcement"><span>{c["header.1"]}</span><span className="announcement-end">{c["header.2"]}<Icon name="sparkles" /></span></div>
<header className="site-header">
<div className="header-main container">
<a href="/" className="brand" aria-label="BabyKangaroo — головна"><div id="logo">{c["header.3"]}<span>{c["header.4"]}</span></div><span id="sublogo">{c["header.5"]}</span></a>
<HeaderSearch placeholder={c["header.6"]} />
<div className="header-actions">{signedIn
  ? <Link className="header-action is-signed-in" href="/account" aria-label="Особистий кабінет (ви увійшли)"><span className="action-icon"><Icon name="user-round-check" /></span><span>Кабінет</span></Link>
  : <Link className="header-action" href="/account/login" aria-label="Увійти або зареєструватися"><span className="action-icon"><Icon name="user-round" /></span><span>Увійти</span></Link>}<button className="header-action" data-panel="favorites" aria-label="Відкрити обране"><span className="action-icon"><Icon name="heart" /><FavoritesCount /></span><span>{c["header.8"]}</span></button><button className="header-action" onClick={openCart} aria-label="Відкрити кошик"><span className="action-icon"><Icon name="shopping-bag" /><b aria-live="polite">{cart?.itemCount ?? 0}</b></span><span>{c["header.10"]}</span></button>{categories.length > 0 && <button ref={toggle} className="bk-menu-toggle" aria-label="Відкрити каталог" aria-expanded={mobileOpen} aria-controls="bk-main-nav" onClick={() => setMobileOpen(!mobileOpen)}><Icon name="menu" /></button>}</div>
</div>
<MegaMenu categories={categories} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
</header>

  </>;
}
