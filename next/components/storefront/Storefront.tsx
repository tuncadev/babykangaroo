'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type MouseEvent } from 'react';
import type { ProductSummary, Category } from '@/lib/homepage-types';
import { money, photoAlt } from '@/lib/homepage-types';
import Icon from './Icon';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import PurchaseForm from '@/components/commerce/PurchaseForm';
import { responsive, SIZES } from '@/lib/image';
import { useReturnFocus } from '@/lib/use-return-focus';

type State = {
  products: ProductSummary[]; categories: Category[]; category: string; query: string; sort: string; favorites: number[];
  filter: (category: string, query?: string) => void; setSort: (value: string) => void;
  toggleFavorite: (id: number) => void; open: (product: ProductSummary, opener?: Element | null) => void;
};
const Context = createContext<State | null>(null);
export function useStorefront() { const value = useContext(Context); if (!value) throw new Error('Storefront provider required'); return value; }
export function FavoritesCount() { return <b aria-hidden="true">{useStorefront().favorites.length}</b>; }
const aliases: Record<string, RegExp> = { brooklyn: /brooklyn|бруклін|бруклин/i, sofia: /sofia|софія|софия/i, bedroom: /bed.room.*5/i, malyatko: /малятко/i };

export default function Storefront({ products, categories, children }: { products: ProductSummary[]; categories: Category[]; children: ReactNode }) {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('featured');
  const { favorites, toggleFavorite, wishlistError, favoritesReady, signedIn } = useCommerce();
  const [variantImage, setVariantImage] = useState('');
  const [product, setProduct] = useState<ProductSummary | null>(null);
  const [panel, setPanel] = useState(false);
  const [ready, setReady] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const [details, setDetails] = useState<{ id: number; gallery: string[]; excerpt: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const favoriteDialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // Focus returns to the card button or header control that opened the quick view or the favourites panel.
  const quickFocus = useReturnFocus(!!product);
  const favoriteFocus = useReturnFocus(panel);
  const { remember: rememberQuickOpener } = quickFocus;
  const openProduct = useCallback((item: ProductSummary, opener?: Element | null) => { rememberQuickOpener(opener); setProduct(item); }, [rememberQuickOpener]);
  useEffect(() => {
    const read = () => { const params = new URLSearchParams(location.search); setCategory(params.get('category') || 'all'); setQuery(params.get('q') || ''); setSort(params.get('sort') || 'featured'); };
    read();
    setReady(true);
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  useEffect(() => {
    if (!ready || location.pathname !== '/') return;
    const url = new URL(location.href);
    for (const [key, value] of Object.entries({ category: category === 'all' ? '' : category, q: query, sort: sort === 'featured' ? '' : sort })) value ? url.searchParams.set(key, value) : url.searchParams.delete(key);
    history.replaceState(null, '', url);
  }, [ready, category, query, sort]);
  useEffect(() => { if (product) { setImageIndex(0); setVariantImage(''); dialog.current?.showModal(); } else dialog.current?.close(); }, [product]);
  // Photos and short text arrive when the dialog opens (/api/products/<id>); the card photo shows meanwhile.
  useEffect(() => {
    if (!product) return;
    const controller = new AbortController();
    fetch(`/api/products/${product.id}`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((result: { gallery: string[]; excerpt: string } | null) => { if (result) setDetails({ id: product.id, gallery: result.gallery ?? [], excerpt: result.excerpt ?? '' }); })
      .catch(() => {});
    return () => controller.abort();
  }, [product]);
  useEffect(() => { if (panel) favoriteDialog.current?.showModal(); else favoriteDialog.current?.close(); }, [panel]);
  function filter(value: string, search = '') { setCategory(value); setQuery(search); }
  function click(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as Element;
    const categoryLink = target.closest<HTMLElement>('[data-category-link]');
    if (categoryLink?.getAttribute('href')?.startsWith('#') && root.current?.querySelector('#collection')) { event.preventDefault(); filter(categoryLink.dataset.categoryLink || 'all'); root.current?.querySelector('#collection')?.scrollIntoView(); }
    const quick = target.closest<HTMLElement>('[data-quickview]');
    if (quick) {
      const alias = quick.dataset.quickview || '';
      const match = products.find((item) => aliases[alias]?.test(item.name));
      if (match) openProduct(match, quick); else { filter('all', alias === 'bedroom' ? 'BED-ROOM' : alias); root.current?.querySelector('#collection')?.scrollIntoView(); }
    }
    const favoritesButton = target.closest('[data-panel="favorites"]');
    if (favoritesButton) { favoriteFocus.remember(favoritesButton); setPanel(true); }

  }
  const extra = product && details?.id === product.id ? details : null;
  const gallery = extra?.gallery.length ? extra.gallery : product?.image ? [product.image] : [];
  return <Context.Provider value={{ products, categories, category, query, sort, favorites, filter, setSort, toggleFavorite, open: openProduct }}>
    <div ref={root} onClick={click}>{children}</div>
    <dialog ref={dialog} className="quickview-dialog" aria-labelledby="product-dialog-title" onClose={() => setProduct(null)} onClick={(event) => { if (event.target === event.currentTarget) setProduct(null); }}>
      <button className="dialog-close" onClick={() => setProduct(null)} aria-label="Закрити"><Icon name="x" /></button>
      {product && <div className="quickview-body"><div className="quickview-gallery">
        {gallery[imageIndex] && <img className="quickview-image" {...responsive(variantImage || gallery[imageIndex], SIZES.half)} alt={photoAlt(variantImage || gallery[imageIndex], gallery, product.imageAlt)} width="600" height="600" />}
        {gallery.length > 1 && <div className="gallery-thumbs">{gallery.map((src, i) => <button key={src} aria-label={`Фото ${i + 1}`} aria-pressed={i === imageIndex} onClick={() => { setVariantImage(''); setImageIndex(i); }}><img {...responsive(src, SIZES.thumb)} alt="" width="64" height="64" loading="lazy" /></button>)}</div>}
      </div><div className="quickview-details"><span className="eyebrow">VIORINA DEKO {product.draft && '· ЧЕРНЕТКА'}</span><h2 id="product-dialog-title">{product.name}</h2><p className="product-price">{product.price === null ? 'Ціну уточнюємо' : `${product.variable ? 'від ' : ''}${money(product.price)}`}</p><PurchaseForm key={product.id} product={product} onAdded={() => setProduct(null)} onImage={setVariantImage} />
      {extra?.excerpt.trim() && <p className="product-excerpt">{extra.excerpt}</p>}
      <button className="button button-outline" onClick={() => toggleFavorite(product.id)} aria-pressed={favorites.includes(product.id)}>{favorites.includes(product.id) ? 'Збережено в обраному' : 'Зберегти в обране'}<Icon name="heart" /></button>
      </div></div>}
    </dialog>
    <dialog ref={favoriteDialog} className="side-panel" aria-labelledby="favorites-title" onClose={() => setPanel(false)}>
      <div className="panel-heading"><h2 id="favorites-title">Ваше обране</h2><button className="dialog-close" onClick={() => setPanel(false)} aria-label="Закрити"><Icon name="x" /></button></div>
      {wishlistError && <p className="commerce-error" role="status">{wishlistError}</p>}
      {!favoritesReady && <p role="status">Завантажуємо обране…</p>}
      {!products.some((item) => favorites.includes(item.id)) && <p className="panel-empty">Зберігайте меблі, які вам сподобалися.</p>}
      {products.filter((item) => favorites.includes(item.id)).map((item) => <div className="favorite-row" key={item.id}><button onClick={() => { const opener = favoriteFocus.current(); setPanel(false); openProduct(item, opener); }}><img {...responsive(item.image, SIZES.thumb)} alt="" width="80" height="80" loading="lazy" /><span>{item.name}</span></button><button onClick={() => toggleFavorite(item.id)} aria-label={`Прибрати ${item.name} з обраного`}><Icon name="x" /></button></div>)}
      <Link href={signedIn ? '/account/wishlist' : '/wishlist'} className="button button-dark" onClick={() => { favoriteFocus.skip(); setPanel(false); }}>Усе обране <Icon name="arrow-right" /></Link>
    </dialog>
  </Context.Provider>;
}
