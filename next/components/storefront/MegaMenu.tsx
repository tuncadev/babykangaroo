'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent } from 'react';
import type { Category, Product } from '@/lib/homepage-types';
import Icon from './Icon';
import { useStorefront } from './Storefront';
import MenuProducts from './MenuProducts';

const productPlural = new Intl.PluralRules('uk');
function productCount(count: number) {
  const label = { zero: 'товарів', one: 'товар', two: 'товари', few: 'товари', many: 'товарів', other: 'товару' }[productPlural.select(count)] ?? 'товарів';
  return `${count} ${label}`;
}

type ProductPreview = { categoryId: number; product: Product } | null;

type Props = { categories: Category[]; mobileOpen: boolean; onMobileClose: () => void };
export default function MegaMenu({ categories, mobileOpen, onMobileClose }: Props) {
  const { products } = useStorefront();
  const productsByCategory = useMemo(() => {
    const groups = new Map<number, Product[]>();
    for (const product of products) for (const id of new Set(product.categoryIds)) {
      const items = groups.get(id) ?? [];
      items.push(product);
      groups.set(id, items);
    }
    return groups;
  }, [products]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [, setFeatured] = useState<Category | null>(null);
  const [hoverPreview, setHoverPreview] = useState<ProductPreview>(null);
  const [focusPreview, setFocusPreview] = useState<ProductPreview>(null);
  const preview = hoverPreview ?? focusPreview;
  const root = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeRef = useRef(onMobileClose);
  useEffect(() => { closeRef.current = onMobileClose; }, [onMobileClose]);
  function clearTimer() { if (timer.current) clearTimeout(timer.current); }
  function closeAll() { setHoverPreview(null); setFocusPreview(null); clearTimer(); setOpenId(null); setFeatured(null); onMobileClose(); }
  function show(category: Category) { setHoverPreview(null); setFocusPreview(null); clearTimer(); const hasContent = category.children.length > 0 || productsByCategory.has(category.id); setOpenId(hasContent ? category.id : null); setFeatured(hasContent ? category : null); }
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) { setOpenId(null); setFeatured(null); } };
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
  // Desktop: start the cards under the parent item, shifting left when they would overflow; wrap when the screen is full.
  useLayoutEffect(() => {
    if (!openId) return;
    const place = () => {
      const inner = nav.current?.querySelector<HTMLElement>(`#bk-menu-panel-${openId} .bk-menu__dropdown-inner`);
      const trigger = inner?.closest('.bk-menu__item')?.querySelector<HTMLElement>('.bk-menu__trigger');
      if (!inner || !trigger || !nav.current) return;
      if (!matchMedia('(min-width: 992px)').matches) { inner.style.width = inner.style.marginLeft = ''; return; }
      const card = 260, gap = 20, pad = 24;
      const navBox = nav.current.getBoundingClientRect();
      const count = inner.querySelectorAll('.bk-menu__groups > .bk-menu__group').length || 1;
      const cols = Math.max(1, Math.min(count, Math.floor((navBox.width - pad * 2 + gap) / (card + gap))));
      const width = cols * card + (cols - 1) * gap;
      const left = Math.min(Math.max(trigger.getBoundingClientRect().left - navBox.left, pad), navBox.width - pad - width);
      inner.style.width = `${width}px`; inner.style.marginLeft = `${left}px`;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [openId]);
  if (!categories.length) return null;
  return <div ref={root} className="bk-menu" onMouseEnter={clearTimer} onMouseLeave={() => { if (matchMedia('(hover: hover) and (min-width: 992px)').matches) timer.current = setTimeout(() => { setOpenId(null); setFeatured(null); }, 160); }} onKeyDown={(event) => {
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
          const hasContent = category.children.length > 0 || productsByCategory.has(category.id);
          const compact = category.children.length <= 3 && category.children.every((child) => !child.children.length);
          const open = hasContent && category.id === openId;
          return <div key={category.id} className={`bk-menu__item${open ? ' is-open' : ''}${hasContent ? '' : ' bk-menu__item--leaf'}${category.children.length ? '' : ' bk-menu__item--no-children'}`} onMouseEnter={() => { if (matchMedia('(hover: hover) and (min-width: 992px)').matches) show(category); }}>
            <div className="bk-menu__trigger"><a href={category.url} data-category-link={category.slug} onClick={(event) => { if (category.children.length && matchMedia('(max-width: 991px)').matches) { event.preventDefault(); open ? setOpenId(null) : show(category); } else closeAll(); }}>{category.name}</a>{hasContent && <button id={`bk-menu-toggle-${category.id}`} aria-label={`Відкрити меню: ${category.name}`} aria-expanded={open} aria-controls={`bk-menu-panel-${category.id}`} onClick={() => open ? setOpenId(null) : show(category)} onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); show(category); } }}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"><path d="m6 9 6 6 6-6" /></svg></button>}</div>
            {hasContent && open && <div id={`bk-menu-panel-${category.id}`} className={`bk-menu__dropdown${compact ? ' bk-menu__dropdown--compact' : ''}`} hidden={!open}>
              <div className="bk-menu__dropdown-inner container">
                <div className="bk-menu__navigation"><div className="bk-menu__groups">
                  {(category.children.length ? category.children : [category]).map((child) => <div className="bk-menu__group bk-menu__category-card" key={child.id} onMouseEnter={() => setFeatured(child)} onFocus={() => setFeatured(child)}>
                    <div className="bk-menu__category-content"><a className="bk-menu__group-heading" href={child.url} data-category-link={child.slug} onClick={closeAll}><span className="bk-menu__heading-copy"><span>{child.name}</span></span><Icon name="arrow-up-right" /></a>
                    {(child.image || (preview?.categoryId === child.id && preview.product.image)) && <a className="bk-menu__category-image" href={child.url} onClick={closeAll} aria-label={`Переглянути ${child.name}`}><img src={preview?.categoryId === child.id ? preview.product.image : child.image} alt={preview?.categoryId === child.id ? preview.product.imageAlt || preview.product.name : child.name} width="320" height="160" /></a>}
                    <CategoryLinks parent={child} productsByCategory={productsByCategory} onChoose={closeAll} onFeature={setFeatured} onProductHover={(product) => setHoverPreview(product?.image ? { categoryId: child.id, product } : null)} onProductFocus={(product) => setFocusPreview(product?.image ? { categoryId: child.id, product } : null)} /></div>
                  </div>)}
                </div>
                {category.children.length > 0 && <MenuProducts category={category} products={directProducts(category, productsByCategory)} onChoose={closeAll} />}</div>
              </div>
            </div>}
          </div>;
        })}
        <a className="bk-menu__accent" href="/catalog-1" data-category-link="all" onClick={closeAll}>Усі меблі <Icon name="arrow-up-right" /></a>
      </div>
    </nav>
    {mobileOpen && <button className="bk-menu__overlay" tabIndex={-1} aria-label="Закрити меню" onClick={closeAll} />}
  </div>;
}
// Membership includes ancestors. Show products at the deepest matching branch,
// plus products on a parent that are not represented in any child branch.
function directProducts(category: Category, productsByCategory: Map<number, Product[]>) {
  return (productsByCategory.get(category.id) ?? []).filter((product) => !category.children.some((child) => product.categoryIds.includes(child.id)));
}
function CategoryLinks({ parent, productsByCategory, onChoose, onFeature, onProductHover, onProductFocus }: {
  parent: Category; productsByCategory: Map<number, Product[]>; onChoose: () => void; onFeature: (category: Category) => void;
  onProductHover: (product: Product | null) => void; onProductFocus: (product: Product | null) => void;
}) {
  const items = directProducts(parent, productsByCategory);
  if (!parent.children.length) return <MenuProducts category={parent} products={items} onChoose={onChoose} onProductHover={onProductHover} onProductFocus={onProductFocus} />;
  const feature = (category: Category) => ({
    onMouseEnter: (event: MouseEvent) => { event.stopPropagation(); onFeature(category); },
    onFocus: (event: FocusEvent) => { event.stopPropagation(); onFeature(category); },
  });
  return <><ul className="bk-menu__links" aria-label={`Підкатегорії: ${parent.name}`}>
    {parent.children.map((item) => <li key={item.id}>
      <a href={item.url} data-category-link={item.slug} onClick={onChoose} {...feature(item)}><span>{item.name}</span><Icon name="arrow-up-right" /></a>
      <CategoryLinks parent={item} productsByCategory={productsByCategory} onChoose={onChoose} onFeature={onFeature} onProductHover={onProductHover} onProductFocus={onProductFocus} />
    </li>)}
  </ul><MenuProducts category={parent} products={items} onChoose={onChoose} onProductHover={onProductHover} onProductFocus={onProductFocus} /></>;
}
