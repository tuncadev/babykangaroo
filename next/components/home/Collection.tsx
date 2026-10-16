'use client';
import { useState } from 'react';
import type { Copy, Category } from '@/lib/homepage-types';
import { useStorefront } from '@/components/storefront/Storefront';
import Select from '@/components/storefront/Select';
import ProductCard from '@/components/storefront/ProductCard';
/** «selected» orders and limits the default grid; «tabs» are the category filters (the homepage leaves out hidden categories). */
export default function Collection({ c, selected, unavailable, tabs }: { c: Copy; selected: number[]; unavailable: boolean; tabs?: Category[] }) {
  const { products, categories: all, category, query, sort, filter, setSort } = useStorefront();
  const categories = tabs ?? all;
  const [expanded, setExpanded] = useState(false);
  const parent = category === 'all' ? undefined : categories.find((item) => item.slug === category || findCategory(item.children, category));
  const isActive = (item: Category) => item.slug === category || !!findCategory(item.children, category);
  const matches = products.filter((item) => (category === 'all' || item.categorySlugs.includes(category)) && `${item.name} ${item.categoryLabel}`.toLocaleLowerCase('uk').includes(query.toLocaleLowerCase('uk').trim()) && (category !== 'all' || query || !selected.length || selected.includes(item.id)));
  if (sort !== 'featured') matches.sort((a, b) => a.price === null ? 1 : b.price === null ? -1 : sort === 'price-asc' ? a.price - b.price : b.price - a.price);
  else if (selected.length) matches.sort((a,b) => selected.indexOf(a.id) - selected.indexOf(b.id));
  const visible = expanded || category !== 'all' || query ? matches : matches.slice(0, 15); // three full rows of five
  return <section className="section collection-section" id="collection" aria-labelledby="collection-title"><div className="container">
    <div className="section-heading"><div><span className="eyebrow">{c['collection.eyebrow']}</span><h2 id="collection-title">{c['collection.heading']}<span className="red-dot">.</span></h2></div><span className="collection-count" role="status">У добірці: {matches.length}</span></div>
    <div className="collection-toolbar"><div className="collection-category-rows">
      <div className="filter-tabs" role="group" aria-label="Категорії товарів"><button className={category === 'all' ? 'active' : ''} aria-pressed={category === 'all'} onClick={() => filter('all')}>Усі меблі</button>{categories.map((item) => <button key={item.slug} className={parent?.slug === item.slug ? 'active' : ''} aria-pressed={parent?.slug === item.slug} onClick={() => filter(item.slug)}>{item.name}</button>)}</div>
      {!!parent?.children.length && <div className="filter-tabs filter-tabs--children" role="group" aria-label={`Підкатегорії: ${parent.name}`}><button className={category === parent.slug ? 'active' : ''} aria-pressed={category === parent.slug} onClick={() => filter(parent.slug)}>Усі: {parent.name}</button>{parent.children.map((item) => <button key={item.slug} className={isActive(item) ? 'active' : ''} aria-pressed={isActive(item)} onClick={() => filter(item.slug)}>{item.name}</button>)}</div>}
    </div><Select className="collection-sort" label="Сортування" value={sort} onChange={setSort} options={[{ value: 'featured', label: 'Наша добірка' }, { value: 'price-asc', label: 'Від дешевших' }, { value: 'price-desc', label: 'Від дорожчих' }]} /></div>
    {category !== 'all' && <div className="search-state"><span>Категорія: {findCategory(categories, category)?.name ?? category}</span><button onClick={() => filter('all')}>Усі меблі</button></div>}
    {query && <div className="search-state"><span>Пошук: «{query}»</span><button onClick={() => filter('all')}>Очистити пошук</button></div>}
    <div className="product-grid">{visible.map((product) => <ProductCard key={product.id} product={product} />)}</div>
    {!matches.length && <div className="empty-state" role="status"><h3>{unavailable ? 'Каталог тимчасово недоступний' : 'Тут поки тихенько'}</h3><p>{unavailable ? 'Будь ласка, поверніться трохи пізніше.' : 'Спробуйте іншу категорію або назву.'}</p>{!unavailable && <button className="button button-outline" onClick={() => filter('all')}>Показати всі меблі</button>}</div>}
    {visible.length < matches.length && <div className="collection-more"><button className="button button-outline" onClick={() => setExpanded(true)}>Показати більше</button></div>}
  </div></section>;
}

function findCategory(items: Category[], slug: string): Category | undefined {
  for (const item of items) { if (item.slug === slug) return item; const found = findCategory(item.children, slug); if (found) return found; }
}
