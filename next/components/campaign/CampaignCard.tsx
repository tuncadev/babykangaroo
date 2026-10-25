'use client';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { money } from '@/lib/homepage-types';
import { responsive } from '@/lib/image';
import { campaignHref, type CampaignItem, type CampaignOffer } from '@/lib/campaigns';
export default function CampaignCard({ item, offer, compare, selected, onCompare }: { item: CampaignItem; offer?: CampaignOffer; compare?: boolean; selected?: boolean; onCompare?: (id: number) => void }) {
  const { favorites, toggleFavorite } = useCommerce();
  const product = item.product, href = campaignHref(item, offer), price = offer?.price ?? product.price;
  return <article className="cp-card">
    <div className="cp-card__image"><Link href={href} aria-label={`Переглянути ${product.name}`}>{(offer?.image || product.image) && <img {...responsive(offer?.image || product.image, '(max-width: 800px) 44vw, 32vw')} alt={product.imageAlt || product.name} loading="lazy" width="620" height="460" />}</Link><button className="cp-save" type="button" onClick={() => toggleFavorite(product.id)} aria-label={`Зберегти ${product.name}`} aria-pressed={favorites.includes(product.id)}><Icon name="heart" /></button>{item.mattress && <span className="cp-card__tag">Матрац у комплекті</span>}</div>
    <div className="cp-card__body"><span className="cp-kicker">VIORINA DEKO · {product.categoryLabel}</span><h3><Link href={href}>{product.name}</Link></h3><p className="cp-card__size"><Icon name="layout-grid" />{item.measure}</p>{item.feature && <p className="cp-card__feature">{item.feature}</p>}<div className="cp-card__bottom"><strong>{price === null ? 'Ціну уточнюємо' : `${product.variable ? 'від ' : ''}${money(price)}`}</strong><Link className="cp-round-link" href={href} aria-label={`Обрати ${product.name}`}><Icon name="arrow-right" /></Link></div>{compare && <label className="cp-compare-choice"><input type="checkbox" checked={selected} onChange={() => onCompare?.(product.id)} /> Порівняти модель</label>}</div>
  </article>;
}
