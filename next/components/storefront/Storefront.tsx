'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type MouseEvent, type FormEvent } from 'react';
import type { Product, Category } from '@/lib/homepage-types';
import { money } from '@/lib/homepage-types';
import Icon from './Icon';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import PurchaseForm from '@/components/commerce/PurchaseForm';

type State = {
  products: Product[]; categories: Category[]; category: string; query: string; sort: string; favorites: number[];
  filter: (category: string, query?: string) => void; setSort: (value: string) => void;
  toggleFavorite: (id: number) => void; open: (product: Product) => void;
};
const Context = createContext<State | null>(null);
export function useStorefront() { const value = useContext(Context); if (!value) throw new Error('Storefront provider required'); return value; }
export function FavoritesCount() { return <b>{useStorefront().favorites.length}</b>; }
const aliases: Record<string, RegExp> = { brooklyn: /brooklyn|бруклін|бруклин/i, sofia: /sofia|софія|софия/i, bedroom: /bed.room.*5/i, malyatko: /малятко/i };

export default function Storefront({ products, categories, children }: { products: Product[]; categories: Category[]; children: ReactNode }) {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('featured');
  const { favorites, toggleFavorite, wishlistError, favoritesReady } = useCommerce();
  const [variantImage, setVariantImage] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [panel, setPanel] = useState(false);
  const [ready, setReady] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const favoriteDialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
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
    const input = root.current?.querySelector<HTMLInputElement>('input[name="search"]');
    if (input) input.value = query;
  }, [ready, category, query, sort]);
  useEffect(() => { if (product) { setImageIndex(0); setVariantImage(''); dialog.current?.showModal(); } else dialog.current?.close(); }, [product]);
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
      if (match) setProduct(match); else { filter('all', alias === 'bedroom' ? 'BED-ROOM' : alias); root.current?.querySelector('#collection')?.scrollIntoView(); }
    }
    if (target.closest('[data-panel="favorites"]')) setPanel(true);

  }
  function submit(event: FormEvent<HTMLDivElement>) {
    if (!(event.target instanceof HTMLFormElement) || !event.target.hasAttribute('data-search-form')) return;
    event.preventDefault();
    const search = String(new FormData(event.target).get('search') || '').trim();
    if (!root.current?.querySelector('#collection')) { window.location.assign('/catalog-1?q=' + encodeURIComponent(search)); return; }
    filter('all', search);
    root.current?.querySelector('#collection')?.scrollIntoView();
  }
  const gallery = product?.gallery.length ? product.gallery : product?.image ? [product.image] : [];
  return <Context.Provider value={{ products, categories, category, query, sort, favorites, filter, setSort, toggleFavorite, open: setProduct }}>
    <div ref={root} onClick={click} onSubmit={submit}>{children}</div>
    <dialog ref={dialog} className="quickview-dialog" aria-labelledby="product-dialog-title" onClose={() => setProduct(null)} onClick={(event) => { if (event.target === event.currentTarget) setProduct(null); }}>
      <button className="dialog-close" onClick={() => setProduct(null)} aria-label="Закрити"><Icon name="x" /></button>
      {product && <div className="quickview-body"><div className="quickview-gallery">
        {gallery[imageIndex] && <img className="quickview-image" src={variantImage || gallery[imageIndex]} alt={product.imageAlt} width="600" height="600" />}
        {gallery.length > 1 && <div className="gallery-thumbs">{gallery.map((src, i) => <button key={src} aria-label={`Фото ${i + 1}`} aria-pressed={i === imageIndex} onClick={() => { setVariantImage(''); setImageIndex(i); }}><img src={src} alt="" width="64" height="64" loading="lazy" /></button>)}</div>}
      </div><div className="quickview-details"><span className="eyebrow">VIORINA DEKO {product.draft && '· ЧЕРНЕТКА'}</span><h2 id="product-dialog-title">{product.name}</h2><p className="product-price">{product.price === null ? 'Ціну уточнюємо' : `${product.variable ? 'від ' : ''}${money(product.price)}`}</p><PurchaseForm key={product.id} product={product} onAdded={() => setProduct(null)} onImage={setVariantImage} />
      {product.excerpt?.trim() && <p className="product-excerpt">{product.excerpt}</p>}
      <button className="button button-outline" onClick={() => toggleFavorite(product.id)} aria-pressed={favorites.includes(product.id)}>{favorites.includes(product.id) ? 'Збережено в обраному' : 'Зберегти в обране'}<Icon name="heart" /></button>
      </div></div>}
    </dialog>
    <dialog ref={favoriteDialog} className="side-panel" aria-labelledby="favorites-title" onClose={() => setPanel(false)}>
      <div className="panel-heading"><h2 id="favorites-title">Ваше обране</h2><button className="dialog-close" onClick={() => setPanel(false)} aria-label="Закрити"><Icon name="x" /></button></div>
      {wishlistError && <p className="commerce-error" role="status">{wishlistError}</p>}
      {!favoritesReady && <p role="status">Завантажуємо обране…</p>}
      {!products.some((item) => favorites.includes(item.id)) && <p className="panel-empty">Зберігайте меблі, які вам сподобалися.</p>}
      {products.filter((item) => favorites.includes(item.id)).map((item) => <div className="favorite-row" key={item.id}><button onClick={() => { setPanel(false); setProduct(item); }}><img src={item.image} alt="" width="80" height="80" /><span>{item.name}</span></button><button onClick={() => toggleFavorite(item.id)} aria-label={`Прибрати ${item.name} з обраного`}><Icon name="x" /></button></div>)}
      <Link href="/wishlist" className="button button-dark" onClick={() => setPanel(false)}>Усе обране <Icon name="arrow-right" /></Link>
    </dialog>
  </Context.Provider>;
}
