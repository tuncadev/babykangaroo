'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Category, ProductSummary } from '@/lib/homepage-types';
import Icon from './Icon';
import { useStorefront } from './Storefront';
import { responsive, SIZES } from '@/lib/image';

const productPlural = new Intl.PluralRules('uk');
function productCount(count: number) {
  const label = { zero: 'товарів', one: 'товар', two: 'товари', few: 'товари', many: 'товарів', other: 'товару' }[productPlural.select(count)] ?? 'товарів';
  return `${count} ${label}`;
}
const desktop = () => matchMedia('(min-width: 992px)').matches;
const hoverable = () => matchMedia('(hover: hover) and (min-width: 992px)').matches;
const visible = (items: Category[]) => items.filter((item) => item.count > 0);

type Props = { categories: Category[]; mobileOpen: boolean; onMobileClose: () => void };

/**
 * Catalogue menu, example 2 «Дві колонки» from html/menu-2.html (owner choice 2026-10-17): a compact panel under the
 * item with subcategories on the left and, for the hovered one, its photo, series and link on the right.
 * Below 992px the same tree is an accordion inside the slide-in drawer.
 */
export default function MegaMenu({ categories, mobileOpen, onMobileClose }: Props) {
  const { products } = useStorefront();
  // The first product photo per category, for subcategories without their own thumbnail.
  const photoByCategory = useMemo(() => {
    const photos = new Map<number, ProductSummary>();
    for (const product of products) if (product.image) for (const id of product.categoryIds) if (!photos.has(id)) photos.set(id, product);
    return photos;
  }, [products]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [activeChild, setActiveChild] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeRef = useRef(onMobileClose);
  useEffect(() => { closeRef.current = onMobileClose; }, [onMobileClose]);

  function clearTimer() { if (timer.current) clearTimeout(timer.current); }
  function show(category: Category) { clearTimer(); setOpenId(category.id); setActiveChild(visible(category.children)[0]?.id ?? null); }
  function hide() { clearTimer(); setOpenId(null); }
  function closeAll() { hide(); onMobileClose(); }

  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpenId(null); };
    document.addEventListener('pointerdown', outside);
    return () => { document.removeEventListener('pointerdown', outside); if (timer.current) clearTimeout(timer.current); };
  }, []);
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nav.current?.querySelector<HTMLButtonElement>('[data-menu-close]')?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, [mobileOpen]);
  useEffect(() => {
    const media = matchMedia('(min-width: 992px)');
    const resize = () => { if (media.matches) closeRef.current(); setOpenId(null); };
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  // Desktop: the panel starts under its item and shifts left when it would leave the screen.
  useLayoutEffect(() => {
    if (!openId) return;
    const place = () => {
      const panel = nav.current?.querySelector<HTMLElement>(`#bk-menu-panel-${openId}`);
      if (!panel) return;
      panel.style.left = '';
      if (!desktop()) return;
      const overflow = panel.getBoundingClientRect().right - (window.innerWidth - 16);
      if (overflow > 0) panel.style.left = `${-overflow}px`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [openId]);

  if (!categories.length) return null;
  return <div ref={root} className="bk-menu" onMouseEnter={clearTimer} onMouseLeave={() => { if (hoverable()) timer.current = setTimeout(hide, 160); }} onKeyDown={(event) => {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      if (!mobileOpen && openId) root.current?.querySelector<HTMLButtonElement>(`#bk-menu-toggle-${openId}`)?.focus();
      closeAll();
    }
    if (event.key === 'Tab' && mobileOpen) {
      const targets = Array.from(nav.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []).filter((element) => element.offsetParent !== null);
      const first = targets[0], last = targets[targets.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }}>
    <nav ref={nav} id="bk-main-nav" className={`bk-menu__nav${mobileOpen ? ' is-mobile-open' : ''}`} aria-label="Каталог меблів" onBlur={(event) => { if (!mobileOpen && !event.currentTarget.contains(event.relatedTarget)) setOpenId(null); }}>
      <div className="bk-menu__mobile-head"><span>Каталог меблів</span><button data-menu-close onClick={closeAll} aria-label="Закрити меню"><Icon name="x" /></button></div>
      <div className="bk-menu__inner container">
        {categories.map((category) => {
          const children = visible(category.children);
          const open = children.length > 0 && category.id === openId;
          return <div key={category.id} className={`bk-menu__item${open ? ' is-open' : ''}${children.length ? '' : ' bk-menu__item--leaf'}`} onMouseEnter={() => { if (hoverable() && children.length) show(category); else if (hoverable()) hide(); }}>
            <div className="bk-menu__trigger"><a href={category.url} data-category-link={category.slug} onClick={(event) => { if (children.length && !desktop()) { event.preventDefault(); open ? hide() : show(category); } else closeAll(); }}>{category.name}</a>
              {children.length > 0 && <button id={`bk-menu-toggle-${category.id}`} aria-label={`Підкатегорії: ${category.name}`} aria-expanded={open} aria-controls={`bk-menu-panel-${category.id}`} onClick={() => open ? hide() : show(category)} onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); show(category); requestAnimationFrame(() => root.current?.querySelector<HTMLAnchorElement>(`#bk-menu-panel-${category.id} a`)?.focus()); } }}><Icon name="chevron-down" /></button>}
            </div>
            {open && <div id={`bk-menu-panel-${category.id}`} className="bk-menu__panel">
              <ul className="bk-menu__list">
                {children.map((child) => {
                  const series = visible(child.children);
                  return <li key={child.id}>
                    <a className={`bk-menu__sub${child.id === activeChild ? ' is-active' : ''}`} href={child.url} data-category-link={child.slug} onClick={closeAll} onMouseEnter={() => setActiveChild(child.id)} onFocus={() => setActiveChild(child.id)}><span>{child.name}</span><small>{child.count}</small><Icon name="chevron-right" /></a>
                    {series.length > 0 && <span className="bk-menu__mobile-series">{series.map((item) => <a key={item.id} href={item.url} data-category-link={item.slug} onClick={closeAll}>{item.name}</a>)}</span>}
                  </li>;
                })}
                <li><a className="bk-menu__all" href={category.url} data-category-link={category.slug} onClick={closeAll}>Усі {category.name.toLowerCase()} · {productCount(category.count)} <Icon name="arrow-right" /></a></li>
              </ul>
              {children.filter((child) => child.id === activeChild).map((child) => {
                const series = visible(child.children);
                const photo = child.image || photoByCategory.get(child.id)?.image || category.image;
                return <div key={child.id} className="bk-menu__pane">
                  {photo && <img {...responsive(photo, '260px')} alt={child.name} width="260" height="150" />}
                  <strong>{child.name}</strong>
                  <span>{productCount(child.count)}</span>
                  {series.length > 0 && <div className="bk-menu__series"><span>Серії</span>{series.map((item) => <a key={item.id} href={item.url} data-category-link={item.slug} onClick={closeAll}>{item.name} <small>{item.count}</small></a>)}</div>}
                  <a className="bk-menu__go" href={child.url} data-category-link={child.slug} onClick={closeAll}>Переглянути <Icon name="arrow-right" /></a>
                </div>;
              })}
            </div>}
          </div>;
        })}
        <a className="bk-menu__accent" href="/catalog" data-category-link="all" onClick={closeAll}>Усі меблі <Icon name="arrow-up-right" /></a>
      </div>
    </nav>
    {mobileOpen && <button className="bk-menu__overlay" tabIndex={-1} aria-label="Закрити меню" onClick={closeAll} />}
  </div>;
}
