'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { Category, ProductSummary } from '@/lib/homepage-types';
import ProductCard from '@/components/storefront/ProductCard';
import Select from '@/components/storefront/Select';
import Icon from '@/components/storefront/Icon';
import CatalogFilters from './CatalogFilters';
import { catalogPageCount, catalogPageItems, catalogPageNumber, catalogPagePath } from '@/lib/catalog-pagination';
import { matchesQuery, searchTerms } from '@/lib/product-search';
import { markSearchPick } from '@/lib/tracking';
import { FILTER_KEYS, PRICE_BUCKETS, availableChoices, buildTaxonomy, categorySelection, countChoice, emptySelection, labelFor, matches, selectableCategories, traitsOf, type FilterKey, type Selection, type Taxonomy } from '@/lib/catalog-facets';

const heading = 'Меблі з фільтрами під рукою';
const subtitle = 'Обирайте категорію, розмір, колір і ціну одночасно — та знайдіть меблі для своєї дитячої.';

type State = Selection & { q: string; sort: string; page: number };
const emptyState = (): State => ({ ...emptySelection(), q: '', sort: 'featured', page: 1 });

/** Filters from the URL; on a category page (/catalog/<slug>) the path's category applies when the query names none. */
function readState(taxonomy: Taxonomy, known: Record<FilterKey, Set<string>>, defaultPage: number, pageCategory?: string): State {
  const params = new URLSearchParams(location.search);
  const state = emptyState();
  for (const key of FILTER_KEYS) if (key !== 'category') state[key] = params.getAll(key).filter((id) => known[key].has(id));
  const explicitCategory = params.has('category');
  const slugs = params.getAll('category').filter((value) => value !== 'all');
  const { category, collection } = categorySelection(explicitCategory || !pageCategory ? slugs : [pageCategory], taxonomy);
  state.category.push(...category); state.collection.push(...collection);
  for (const key of FILTER_KEYS) state[key] = [...new Set(state[key])];
  state.q = params.get('q') || '';
  state.sort = params.get('sort') || 'featured';
  const pageValues = params.getAll('page');
  const hasFilters = [...FILTER_KEYS, 'q', 'sort'].some((key) => params.has(key));
  state.page = hasFilters ? catalogPageNumber(pageValues.length === 1 ? pageValues[0] : undefined) : defaultPage;
  return state;
}

/** The catalogue (design variant 1, owner choice 2026-10-16): sidebar filters, /catalog and /catalog/<category slug>. */
export default function CatalogPage({ products, categories, unavailable, category, label, initialPage, basePath }: { initialPage: number; basePath: string; products: ProductSummary[]; categories: Category[]; unavailable: boolean; category?: Category; label?: string }) {
  const taxonomy = useMemo(() => buildTaxonomy(categories), [categories]);
  const series = category && taxonomy.collections.find((item) => item.slugs.includes(category.slug));
  const defaultSelection = useMemo(() => ({ ...emptySelection(), ...(category ? categorySelection([category.slug], taxonomy) : {}) }), [category, taxonomy]);
  // The server renders the page category's own selection (chip and filtered grid), so hydration does not move the grid (layout shift, audit 7.2).
  const [filters, setFilters] = useState<State>(() => ({ ...emptyState(), ...defaultSelection, page: initialPage }));
  const [ready, setReady] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const indexed = useMemo(() => products.map((product) => ({ product, traits: traitsOf(product) })), [products]);
  const choices = useMemo(() => availableChoices(indexed), [indexed]);
  const known = useMemo<Record<FilterKey, Set<string>>>(() => ({
    category: selectableCategories(taxonomy),
    collection: new Set(taxonomy.collections.map((item) => item.id)),
    size: new Set(choices.sizes.map((item) => item.id)),
    color: new Set(choices.colors.map((item) => item.id)),
    option: new Set(choices.options.map((item) => item.id)),
    price: new Set(PRICE_BUCKETS.map((item) => item.id)),
  }), [taxonomy, choices]);
  useEffect(() => {
    const read = () => setFilters(readState(taxonomy, known, initialPage, category?.slug));
    read(); setReady(true);
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [taxonomy, known, category, initialPage]);
  const defaultCategory = (['category', 'collection'] as const).every((key) =>
    filters[key].length === defaultSelection[key].length && filters[key].every((value) => defaultSelection[key].includes(value)));
  const clean = defaultCategory && !filters.q && filters.sort === 'featured' && FILTER_KEYS.every((key) => key === 'category' || key === 'collection' || filters[key].length === 0);
  useEffect(() => {
    if (!ready) return;
    const url = new URL(location.href);
    for (const key of [...FILTER_KEYS, 'q', 'sort', 'page']) url.searchParams.delete(key);
    for (const key of FILTER_KEYS) {
      if (defaultCategory && (key === 'category' || key === 'collection')) continue;
      filters[key].forEach((value) => url.searchParams.append(key, value));
    }
    if (category && !defaultCategory && !filters.category.length) url.searchParams.set('category', 'all');
    if (filters.q) url.searchParams.set('q', filters.q);
    if (filters.sort !== 'featured') url.searchParams.set('sort', filters.sort);
    if (filters.page > 1) url.searchParams.set('page', String(filters.page));
    history.replaceState(null, '', url);
  }, [filters, ready, defaultCategory, category]);
  function patch(values: Partial<State>) { setFilters((old) => ({ ...old, page: 1, ...values })); }
  function toggle(key: FilterKey, value: string) { setFilters((old) => ({ ...old, page: 1, [key]: old[key].includes(value) ? old[key].filter((v) => v !== value) : [...old[key], value] })); }
  const clearGroup = (key: FilterKey) => patch({ [key]: [] });
  const clearAll = () => setFilters(emptyState());

  const terms = searchTerms(filters.q);
  const text = (item: { product: ProductSummary }) => matchesQuery(item.product, terms);
  const matching = indexed.filter((item) => text(item) && matches(item, filters, taxonomy)).map((item) => item.product);
  if (filters.sort === 'name') matching.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  else if (filters.sort === 'price-asc' || filters.sort === 'price-desc') matching.sort((a, b) => a.price === null ? 1 : b.price === null ? -1 : filters.sort === 'price-asc' ? a.price - b.price : b.price - a.price);
  const totalPages = catalogPageCount(matching.length);
  const page = Math.min(filters.page, totalPages);
  const pageControl = (target: number, text: string) => clean && target >= 1 && target <= totalPages
    ? <Link href={catalogPagePath(basePath, target)} prefetch={false}>{text}</Link>
    : <button disabled={target < 1 || target > totalPages} onClick={() => patch({ page: target })}>{text}</button>;
  const activeCount = FILTER_KEYS.reduce((sum, key) => sum + filters[key].length, 0);
  const count = <p className="catalog-result-count" role="status"><strong>Знайдено: {matching.length}</strong></p>;
  const sort = <Select label="Сортування" value={filters.sort} onChange={(sort) => patch({ sort })} options={[{ value: 'featured', label: 'Наша добірка' }, { value: 'price-asc', label: 'Від дешевших' }, { value: 'price-desc', label: 'Від дорожчих' }, { value: 'name', label: 'За назвою' }]} />;
  const groups = () => <CatalogFilters taxonomy={taxonomy} selection={filters} choices={choices} count={(key, id) => countChoice(indexed, filters, taxonomy, key, id, text)} onToggle={toggle} onClearGroup={clearGroup} onClearAll={clearAll} />;
  return <main id="main" className="catalog-page">
    <section className="section catalog-hero container"><div className="catalog-hero-top"><span className="eyebrow">КАТАЛОГ МЕБЛІВ</span></div><h1>{category ? label || category.name : heading}<span className="red-dot">.</span></h1><p className="catalog-hero-subtitle">{category?.description || subtitle}</p></section>
    <div className="section container catalog-layout">
      <aside className="catalog-filters catalog-desktop-filters" aria-label="Фільтри товарів">{groups()}</aside>
      <div className="catalog-results" onClickCapture={(event) => { const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="/product/"]'); if (link && filters.q.trim()) markSearchPick(new URL(link.href).pathname); }}>
        <div className="catalog-toolbar">
          <button className="mobile-filter-button" onClick={() => dialog.current?.showModal()}><Icon name="sliders-horizontal" />Фільтри</button>
          {count}{sort}
        </div>
        <label className="catalog-search"><span className="sr-only">Пошук меблів</span><input type="search" placeholder="Пошук меблів…" value={filters.q} onChange={(e) => patch({ q: e.target.value })} /></label>
        {series && <Link className="text-link" href={`/catalog?collection=${encodeURIComponent(series.id)}`}>Усі меблі серії {series.label} <Icon name="arrow-right" /></Link>}
        <div className="active-filters">{FILTER_KEYS.flatMap((key) => filters[key].map((value) => <button key={`${key}-${value}`} className="filter-chip" onClick={() => toggle(key, value)}>{labelFor(key, value, taxonomy)}<Icon name="x" /></button>))}{(activeCount > 0 || filters.q) && <button className="filter-chip filter-chip--clear" onClick={clearAll}>Очистити все</button>}</div>
        <h2 className="sr-only">Товари ({matching.length})</h2>
        <div className="product-grid">{catalogPageItems(matching, page).map((product, i) => <ProductCard key={product.id} product={product} priority={i < 4} />)}</div>
        {!matching.length && <div className="empty-state" role="status"><Icon name="search" /><h2>{unavailable ? 'Каталог тимчасово недоступний' : 'Тут поки тихенько'}</h2><p>{unavailable ? 'Спробуйте відкрити сторінку пізніше.' : 'Спробуйте змінити пошук або прибрати частину фільтрів.'}</p>{!unavailable && <button className="button button-outline" onClick={clearAll}>Скинути фільтри</button>}</div>}
        {totalPages > 1 && <nav className="catalog-pagination" aria-label="Сторінки каталогу">{pageControl(page - 1, '← Назад')}<span>{page} / {totalPages}</span>{pageControl(page + 1, 'Далі →')}</nav>}
      </div>
    </div>
    <dialog ref={dialog} className="catalog-filter-dialog" aria-label="Фільтри товарів" onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}><div><button className="dialog-close" onClick={() => dialog.current?.close()} aria-label="Закрити фільтри"><Icon name="x" /></button>{groups()}<button className="button button-dark" onClick={() => dialog.current?.close()}>Показати товари ({matching.length})</button></div></dialog>
  </main>;
}
