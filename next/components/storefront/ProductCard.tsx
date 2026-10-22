'use client';
import type { ProductSummary } from '@/lib/homepage-types';
import { money } from '@/lib/homepage-types';
import { useStorefront } from './Storefront';
import Icon from './Icon';
import Link from 'next/link';
import { productUrl } from '@/lib/product-url';
import { responsive, SIZES } from '@/lib/image';
export default function ProductCard({ product, variant, priority = false }: { product: ProductSummary; variant?: 'fan' | 'editorial' | 'orbit' | 'ribbon' | 'step' | 'duel' | 'mosaic'; priority?: boolean }) {
  const { favorites, toggleFavorite, open } = useStorefront();
  const saved = favorites.includes(product.id);
  const price = product.price === null ? 'Ціну уточнюємо' : `${product.variable ? 'від ' : ''}${money(product.price)}`;
  const favorite = <button className={variant ? 'bk-card__heart' : 'favorite-button'} onClick={() => toggleFavorite(product.id)} aria-pressed={saved} aria-label={`${saved ? 'Прибрати з обраного' : 'Додати в обране'}: ${product.name}`}><Icon name="heart" /></button>;
  if (variant) return <article className={`bk-card bk-card--${variant}`}>
    <Link className="product-card-link" href={productUrl(product)} aria-label={`Переглянути ${product.name}`} tabIndex={-1} />
    <div className="bk-card__visual"><Link href={productUrl(product)} className="product-image-button" aria-label={`Переглянути ${product.name}`}><img {...responsive(product.image, SIZES.card)} alt={product.imageAlt} loading="lazy" width="450" height="450" /></Link><span className="bk-card__badge">{product.draft ? 'ЧЕРНЕТКА' : 'VIORINA DEKO'}</span>{favorite}{variant === 'editorial' && <span className="bk-card__scribble">для маленьких мрій</span>}</div>
    <div className="bk-card__body"><div className="bk-card__meta"><span>{product.categoryLabel}</span></div><h3><Link href={productUrl(product)}>{product.name}</Link></h3><p className="bk-card__description">{product.description}</p><div className="bk-card__bottom"><strong>{price}</strong><button className="bk-card__add" onClick={(event) => open(product, event.currentTarget)} aria-label={`Обрати варіант і додати ${product.name} до кошика`}><Icon name="shopping-bag" /></button></div></div>
  </article>;
  return <article className="product-card"><Link className="product-card-link" href={productUrl(product)} aria-label={`Переглянути ${product.name}`} tabIndex={-1} /><div className="product-media"><Link href={productUrl(product)} className="product-image-button" aria-label={`Переглянути ${product.name}`}><img {...responsive(product.image, SIZES.card)} alt={product.imageAlt} width="450" height="450" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} /></Link><span className="product-badge">{product.draft ? 'ЧЕРНЕТКА' : 'VIORINA DEKO'}</span>{favorite}</div><div className="product-info"><div className="product-meta"><span>{product.categoryLabel}</span></div><h3><Link href={productUrl(product)}>{product.name}</Link></h3><div className="product-bottom"><span className="product-price">{price}</span><button className="add-button" onClick={(event) => open(product, event.currentTarget)} aria-label={`Обрати варіант і додати ${product.name} до кошика`}><Icon name="shopping-bag" /></button></div></div></article>;
}
