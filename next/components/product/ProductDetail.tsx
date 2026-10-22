'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import type { Product, ProductSummary } from '@/lib/homepage-types';
import { money, photoAlt } from '@/lib/homepage-types';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import PurchaseForm from '@/components/commerce/PurchaseForm';
import ProductBuyBar from './ProductBuyBar';
import ProductCard from '@/components/storefront/ProductCard';
import Icon from '@/components/storefront/Icon';
import { responsive, SIZES } from '@/lib/image';
type Crumb = { name: string; path: string };
/**
 * Головна / Каталог / categories / product. At ≤ 600 px only Головна, the closest parent and the product show
 * (`breadcrumbs__middle` is hidden); the JSON-LD keeps the full trail.
 */
function Breadcrumbs({ items }: { items: Crumb[] }) {
  const current = items[items.length - 1];
  const links = items.slice(0, -1);
  return <nav className="breadcrumbs breadcrumbs--product container" aria-label="Навігаційний ланцюжок">
    {links.map((item, i) => <span key={item.path} className={i > 0 && i < links.length - 1 ? 'breadcrumbs__item breadcrumbs__middle' : 'breadcrumbs__item'}><Link href={item.path}>{item.name}</Link><span aria-hidden="true">/</span></span>)}
    <span className="breadcrumbs__item" aria-current="page">{current.name}</span>
  </nav>;
}
export default function ProductDetail({ product, related, breadcrumbs }: { product: Product; related: ProductSummary[]; breadcrumbs: Crumb[] }) {
  const { favorites, toggleFavorite } = useCommerce();
  const [image, setImage] = useState(product.image);
  const priceBlock = useRef<HTMLDivElement>(null);
  const optionsBlock = useRef<HTMLDivElement>(null);
  const gallery = [...new Set([product.image, ...product.gallery].filter(Boolean))];
  return <main id="main">
    <Breadcrumbs items={breadcrumbs} />
    <section className="product-detail container">
      <div className="product-detail__media"><div className="product-detail__image-wrap"><span className="product-detail__badge">VIORINA DEKO {product.draft && '· ЧЕРНЕТКА'}</span>{image && <img {...responsive(image, SIZES.half)} alt={photoAlt(image, gallery, product.imageAlt)} width="700" height="700" fetchPriority="high" />}<button className="product-detail__favorite" onClick={() => toggleFavorite(product.id)} aria-label="Зберегти в обране" aria-pressed={favorites.includes(product.id)}><Icon name="heart" /></button></div>
        {gallery.length > 1 && <div className="gallery-thumbs">{gallery.map((src, i) => <button key={src} onClick={() => setImage(src)} aria-label={`Фото ${i + 1}`} aria-pressed={image === src}><img {...responsive(src, SIZES.thumb)} alt="" width="64" height="64" loading="lazy" /></button>)}</div>}
      </div>
      <div className="product-detail__content"><span className="eyebrow">{product.categoryLabel}</span><h1>{product.name}</h1>{product.excerpt && <p className="product-detail__intro">{product.excerpt}</p>}<div ref={priceBlock} className="product-detail__price"><span>{product.variable ? 'Ціна від' : 'Ціна'}</span><strong>{product.price === null ? 'Ціну уточнюємо' : money(product.price)}</strong></div>
        <div ref={optionsBlock} className="product-detail__options"><PurchaseForm product={product} onAdded={() => {}} onImage={setImage} /></div>
        <div className="product-detail__notes"><div><Icon name="truck" /><span><strong>Доставка</strong><small><Link href="/delivery-and-returns">Умови доставки та повернення</Link></small></span></div><div><Icon name="heart" /><span><strong>Допоможемо з вибором</strong><small><Link href="/contacts">Зв’язатися з нами</Link></small></span></div></div>
      </div>
    </section>
    {(product.descriptionHtml || product.attributes.length > 0) && <section className="product-detail__description section container">
      <div className="product-detail__description-side"><span className="eyebrow">ПРО МОДЕЛЬ</span><h2>Опис і характеристики</h2>
        {product.attributes.length > 0 && <dl className="product-specs">{product.attributes.map((attribute) => <div key={attribute.name}><dt>{attribute.name}</dt><dd>{attribute.values.map((value) => <span key={value}>{value}</span>)}</dd></div>)}</dl>}
      </div>
      {product.descriptionHtml && <div className="product-prose" dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />}
    </section>}
    <ProductBuyBar product={product} price={priceBlock} options={optionsBlock} />
    {related.length > 0 && <section className="section container product-related"><div className="section-heading"><div><span className="eyebrow">ЩЕ ДЛЯ ДИТЯЧОЇ</span><h2>Можливо, вам сподобається<span className="red-dot">.</span></h2></div><Link className="text-link" href="/catalog">До каталогу <Icon name="arrow-up-right" /></Link></div><div className="product-grid product-grid--related">{related.map((item) => <ProductCard key={item.id} product={item} />)}</div></section>}
  </main>;
}
