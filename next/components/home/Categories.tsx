import type { Copy, Category } from '@/lib/homepage-types';
import Icon from '@/components/storefront/Icon';
import { responsive, SIZES } from '@/lib/image';
/** «Кожній мрії — своє місце»: the categories chosen for homepage cards in wp-admin (first 10 by position). */
export default function Categories({ c, categories }: { c: Copy; categories: Category[] }) {
  if (!categories.length) return null;
  return <section className="section container categories" id="categories" aria-labelledby="categories-title"><div className="section-heading"><div><span className="eyebrow">{c['categories.eyebrow']}</span><h2 id="categories-title">{c['categories.heading']}<span className="red-dot">.</span></h2></div><a className="text-link" href="#collection" data-category-link="all">Уся колекція <Icon name="arrow-up-right" /></a></div><div className="category-grid bk-category-grid">{categories.map((category, i) => <a key={category.id} className={`category-card ${['lavender','sage','peach','sand'][i % 4]}`} href={category.url} data-category-link={category.slug}><div className="category-media">{category.image && <img {...responsive(category.image, SIZES.category)} alt="" loading="lazy" width="480" height="340" />}</div><div className="category-caption"><div><h3>{category.name}</h3><p>{category.description || `Товарів: ${category.count}`}</p></div><span className="circle-link"><Icon name="arrow-up-right" /></span></div></a>)}</div></section>;
}
