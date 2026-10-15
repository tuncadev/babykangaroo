'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Category, Product } from '@/lib/homepage-types';
import ProductCard from '@/components/storefront/ProductCard';
import Select from '@/components/storefront/Select';
import Icon from '@/components/storefront/Icon';
import CatalogFilters from './CatalogFilters';
import { matchesQuery, searchTerms } from '@/lib/product-search';
import { markSearchPick } from '@/lib/tracking';
import { FILTER_KEYS, PRICE_BUCKETS, availableChoices, buildTaxonomy, countChoice, emptySelection, fromCategoryParam, labelFor, matches, traitsOf, type FilterKey, type Selection, type Taxonomy } from '@/lib/catalog-facets';

const headings = ['Меблі з фільтрами під рукою', 'Оберіть кімнату мрії поглядом', 'Компактний перегляд без зайвого прокручування'];
const subtitles = ['Обирайте категорію, розмір, колір і ціну одночасно — та знайдіть меблі для своєї дитячої.', 'Почніть із категорії, яка надихає, а тоді звузьте добірку за кольором.', 'Фільтри та перемикач сітки й списку для швидкого порівняння меблів.'];

type State = Selection & { q: string; sort: string; view: string; page: number };
const emptyState = (): State => ({ ...emptySelection(), q: '', sort: 'featured', view: 'grid', page: 1 });

function readState(taxonomy: Taxonomy, known: Record<FilterKey, Set<string>>): State {
  const params = new URLSearchParams(location.search);
  const state = emptyState();
  for (const key of FILTER_KEYS) if (key !== 'category') state[key] = params.getAll(key).filter((id) => known[key].has(id));
  for (const slug of params.getAll('category').filter((value) => value !== 'all')) {
    const { category, collection } = fromCategoryParam(slug, taxonomy);
    if (category) state.category.push(...category.filter((id) => known.category.has(id)));
    if (collection && known.collection.has(collection)) state.collection.push(collection);
  }
  for (const key of FILTER_KEYS) state[key] = [...new Set(state[key])];
  state.q = params.get('q') || '';
  state.sort = params.get('sort') || 'featured';
  state.view = params.get('view') || 'grid';
  state.page = Math.max(1, Number(params.get('page')) || 1);
  return state;
}

export default function CatalogPage({ variant, products, categories, unavailable }: { variant: 1 | 2 | 3; products: Product[]; categories: Category[]; unavailable: boolean }) {
  const [filters, setFilters] = useState<State>(emptyState);
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const taxonomy = useMemo(() => buildTaxonomy(categories), [categories]);
  const indexed = useMemo(() => products.map((product) => ({ product, traits: traitsOf(product) })), [products]);
  const choices = useMemo(() => availableChoices(indexed), [indexed]);
  const known = useMemo<Record<FilterKey, Set<string>>>(() => ({
    category: new Set(taxonomy.tree.flatMap(({ parent, children }) => children.length ? children.map((child) => child.slug) : [parent.slug])),
    collection: new Set(taxonomy.collections.map((item) => item.id)),
    size: new Set(choices.sizes.map((item) => item.id)),
    color: new Set(choices.colors.map((item) => item.id)),
    option: new Set(choices.options.map((item) => item.id)),
    price: new Set(PRICE_BUCKETS.map((item) => item.id)),
  }), [taxonomy, choices]);
  useEffect(() => {
    const read = () => setFilters(readState(taxonomy, known));
    read(); setReady(true);
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [taxonomy, known]);
  useEffect(() => {
    if (!ready) return;
    const url = new URL(location.href);
    for (const key of [...FILTER_KEYS, 'q', 'sort', 'view', 'page']) url.searchParams.delete(key);
    for (const key of FILTER_KEYS) filters[key].forEach((value) => url.searchParams.append(key, value));
    if (filters.q) url.searchParams.set('q', filters.q);
    if (filters.sort !== 'featured') url.searchParams.set('sort', filters.sort);
    if (filters.view === 'list') url.searchParams.set('view', 'list');
    if (filters.page > 1) url.searchParams.set('page', String(filters.page));
    history.replaceState(null, '', url);
  }, [filters, ready]);
  function patch(values: Partial<State>) { setFilters((old) => ({ ...old, page: 1, ...values })); }
  function toggle(key: FilterKey, value: string) { setFilters((old) => ({ ...old, page: 1, [key]: old[key].includes(value) ? old[key].filter((v) => v !== value) : [...old[key], value] })); }
  const clearGroup = (key: FilterKey) => patch({ [key]: [] });
  const clearAll = () => setFilters(emptyState());

  const terms = searchTerms(filters.q);
  const text = (item: { product: Product }) => matchesQuery(item.product, terms);
  const matching = indexed.filter((item) => text(item) && matches(item, filters, taxonomy)).map((item) => item.product);
  if (filters.sort === 'name') matching.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  else if (filters.sort === 'price-asc' || filters.sort === 'price-desc') matching.sort((a, b) => a.price === null ? 1 : b.price === null ? -1 : filters.sort === 'price-asc' ? a.price - b.price : b.price - a.price);
  const totalPages = Math.max(1, Math.ceil(matching.length / 24));
  const page = Math.min(filters.page, totalPages);
  const activeCount = FILTER_KEYS.reduce((sum, key) => sum + filters[key].length, 0);
  const count = <p className="catalog-result-count" role="status"><strong>Знайдено: {matching.length}</strong></p>;
  const sort = <Select label="Сортування" value={filters.sort} onChange={(sort) => patch({ sort })} options={[{ value: 'featured', label: 'Наша добірка' }, { value: 'price-asc', label: 'Від дешевших' }, { value: 'price-desc', label: 'Від дорожчих' }, { value: 'name', label: 'За назвою' }]} />;
  const groups = () => <CatalogFilters taxonomy={taxonomy} selection={filters} choices={choices} count={(key, id) => countChoice(indexed, filters, taxonomy, key, id, text)} onToggle={toggle} onClearGroup={clearGroup} onClearAll={clearAll} />;
  const railKids = (slug: string) => taxonomy.childrenOf.get(slug) ?? [slug];
  const categoryOptions = [{ value: '', label: 'Усі категорії' }, ...taxonomy.tree.flatMap(({ parent, children }) => children.length
    ? [{ value: `parent-${parent.slug}`, label: parent.name, disabled: true }, ...children.map((child) => ({ value: child.slug, label: `— ${child.name}` }))]
    : [{ value: parent.slug, label: parent.name }])];
  return <main id="main" className="catalog-page">
    <section className="section catalog-hero container"><div className="catalog-hero-top"><span className="eyebrow">КАТАЛОГ МЕБЛІВ</span><nav className="catalog-variant-switch" aria-label="Варіанти каталогу">{[1, 2, 3].map((n) => <Link key={n} href={`/catalog-${n}`} aria-current={variant === n ? 'page' : undefined}>Варіант {n}</Link>)}</nav></div><h1>{headings[variant - 1]}<span className="red-dot">.</span></h1><p className="catalog-hero-subtitle">{subtitles[variant - 1]}</p></section>
    <div className={`section container ${variant === 1 ? 'catalog-layout' : ''}`}>
      {variant === 1 && <aside className="catalog-filters catalog-desktop-filters" aria-label="Фільтри товарів">{groups()}</aside>}
      <div className="catalog-results" onClickCapture={(event) => { const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/product/"]'); if (link && filters.q.trim()) markSearchPick(new URL(link.href).pathname); }}>
        {variant === 2 && <div className="category-grid category-grid--rail">{taxonomy.tree.map(({ parent: c }, i) => <button key={c.id} className={`category-card ${['lavender', 'sage', 'peach', 'sand'][i % 4]}`} aria-pressed={railKids(c.slug).every((slug) => filters.category.includes(slug))} onClick={() => patch({ category: railKids(c.slug).every((slug) => filters.category.includes(slug)) ? [] : railKids(c.slug) })}><div className="category-media">{c.image && <img src={c.image} alt="" width="480" height="340" loading="lazy" />}</div><div className="category-caption"><div><h3>{c.name}</h3><p>{c.description || `Товарів: ${c.count}`}</p></div><span className="circle-link"><Icon name="arrow-up-right" /></span></div></button>)}</div>}
        <div className={variant === 3 ? 'catalog-sticky-bar' : `catalog-toolbar ${variant === 2 ? 'catalog-toolbar--rail' : ''}`}>
          {variant === 1 && <button className="mobile-filter-button" onClick={() => dialog.current?.showModal()}><Icon name="sliders-horizontal" />Фільтри</button>}
          {variant === 2 && <div className="color-chip-row">{choices.colors.map((color) => <button key={color.id} className="color-chip" aria-pressed={filters.color.includes(color.id)} onClick={() => toggle('color', color.id)}>{color.label}</button>)}</div>}
          {variant === 3 && <><Select className="compact-select" label="Категорія" value={filters.category[0] || ''} onChange={(value) => patch({ category: value ? [value] : [] })} options={categoryOptions} /><div className="price-chip-row">{PRICE_BUCKETS.map((price) => <button key={price.id} className="price-chip" aria-pressed={filters.price.includes(price.id)} onClick={() => toggle('price', price.id)}>{price.label}</button>)}</div></>}
          {count}{sort}
          {variant === 3 && <div className="view-toggle" role="group" aria-label="Вигляд списку">{['grid', 'list'].map((view) => <button key={view} aria-label={view === 'grid' ? 'Сітка' : 'Список'} aria-pressed={filters.view === view} onClick={() => patch({ view })}><Icon name={view === 'grid' ? 'layout-grid' : 'list'} /></button>)}</div>}
        </div>
        <label className="catalog-search"><span className="sr-only">Пошук меблів</span><input type="search" placeholder="Пошук меблів…" value={filters.q} onChange={(e) => patch({ q: e.target.value })} /></label>
        <div className="active-filters">{FILTER_KEYS.flatMap((key) => filters[key].map((value) => <button key={`${key}-${value}`} className="filter-chip" onClick={() => toggle(key, value)}>{labelFor(key, value, taxonomy)}<Icon name="x" /></button>))}{(activeCount > 0 || filters.q) && <button className="filter-chip filter-chip--clear" onClick={clearAll}>Очистити все</button>}</div>
        <div className={`product-grid ${variant === 3 && filters.view === 'list' ? 'product-grid--list' : ''}`}>{matching.slice((page - 1) * 24, page * 24).map((product) => <ProductCard key={product.id} product={product} />)}</div>
        {!matching.length && <div className="empty-state" role="status"><Icon name="search" /><h2>{unavailable ? 'Каталог тимчасово недоступний' : 'Тут поки тихенько'}</h2><p>{unavailable ? 'Спробуйте відкрити сторінку пізніше.' : 'Спробуйте змінити пошук або прибрати частину фільтрів.'}</p>{!unavailable && <button className="button button-outline" onClick={clearAll}>Скинути фільтри</button>}</div>}
        {totalPages > 1 && <nav className="catalog-pagination" aria-label="Сторінки каталогу"><button disabled={page <= 1} onClick={() => patch({ page: page - 1 })}>← Назад</button><span>{page} / {totalPages}</span><button disabled={page >= totalPages} onClick={() => patch({ page: page + 1 })}>Далі →</button></nav>}
      </div>
    </div>
    <dialog ref={dialog} className="catalog-filter-dialog" aria-label="Фільтри товарів" onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}><div><button className="dialog-close" onClick={() => dialog.current?.close()} aria-label="Закрити фільтри"><Icon name="x" /></button>{groups()}<button className="button button-dark" onClick={() => dialog.current?.close()}>Показати товари ({matching.length})</button></div></dialog>
  </main>;
}
