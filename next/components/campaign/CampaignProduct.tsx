'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import PurchaseForm from '@/components/commerce/PurchaseForm';
import Icon from '@/components/storefront/Icon';
import { money, photoAlt } from '@/lib/homepage-types';
import { collectionHref, type CampaignItem } from '@/lib/campaigns';
import { responsive } from '@/lib/image';

export default function CampaignProduct({ item, gallery, intro, familyLabel, email }: { item: CampaignItem; gallery: string[]; intro: string; familyLabel: string; email?: string }) {
  const product = item.product;
  const { favorites,toggleFavorite } = useCommerce();
  const [image,setImage] = useState(product.image), [price,setPrice] = useState<number|null>(null);
  const photos = [...new Set([product.image,...gallery].filter(Boolean))];
  const label = price === null ? product.price === null ? 'Ціну уточнюємо' : `від ${money(product.price)}` : money(price);
  return <><nav className="cp-breadcrumb container" aria-label="Ви тут"><Link href="/campaigns">Для дитячої</Link><span>/</span><Link href={collectionHref(item.family)}>{familyLabel}</Link><span>/</span><span>{product.name}</span></nav><section className="cp-product-layout container">
    <div className="cp-product-mobile-head"><span className="cp-kicker">VIORINA DEKO</span><h1>{product.name}</h1><div><strong aria-live="polite">{label}</strong><span>{item.mattress ? 'Матрац у комплекті' : item.measure}</span></div></div>
    <div className="cp-gallery"><div className="cp-gallery__main">{image && <img {...responsive(image,'(max-width: 800px) 90vw, 55vw')} alt={photoAlt(image,photos,product.imageAlt || product.name)} width="1000" height="800" fetchPriority="high" />}<button type="button" className="cp-save" onClick={() => toggleFavorite(product.id)} aria-pressed={favorites.includes(product.id)} aria-label={`Зберегти ${product.name}`}><Icon name="heart" /></button></div><div className="cp-thumbs" aria-label="Фотографії моделі">{photos.map((src,index) => <button type="button" key={src} onClick={() => setImage(src)} aria-label={`Фото ${index+1} моделі ${product.name}`} aria-pressed={image === src}><img {...responsive(src,'90px')} alt="" width="110" height="90" /></button>)}</div><p className="cp-photo-note">На фото можуть бути інші кольори й додаткові елементи. Орієнтуйтеся на обраний варіант і його комплектацію.</p></div>
    <div className="cp-buy"><span className="cp-kicker">VIORINA DEKO · {product.categoryLabel}</span><h1>{product.name}</h1>{intro && <p className="cp-buy__intro">{intro}</p>}<div className="cp-buy__features"><span><Icon name="layout-grid" />{item.measure}</span>{item.mattress && <span><Icon name="check" />Матрац у комплекті</span>}</div><PurchaseForm product={product} onAdded={() => {}} onImage={setImage} onPrice={setPrice} /><p className="cp-buy__delivery"><Icon name="truck" />До відділення Нової пошти — безкоштовно</p><div className="cp-buy__payments"><Icon name="credit-card" /><span>Карткою · Apple Pay · Google Pay · Післяплата</span></div><a className="cp-question" href={email ? `mailto:${email}?subject=${encodeURIComponent('Питання про '+product.name)}` : '/contacts'}><Icon name="message-circle" />Запитати про цю модель</a></div>
  </section></>;
}
