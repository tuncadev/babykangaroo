'use client';
import { useState } from 'react';
import Link from 'next/link';
import type { CampaignItem } from '@/lib/campaigns';
import Icon from '@/components/storefront/Icon';
import CampaignCard from './CampaignCard';
export function Pagination({ count, limit, onMore }: { count: number; limit: number; onMore: () => void }) {
  if (!count) return null;
  return <div className="cp-pagination"><p role="status" aria-live="polite">Показано {Math.min(limit,count)} із {count}</p>{limit < count && <button type="button" className="button button-outline" onClick={event => {
    const section = event.currentTarget.closest('section'); onMore();
    if (limit+6 >= count) requestAnimationFrame(() => section?.querySelectorAll<HTMLElement>('.cp-card')[limit]?.querySelector<HTMLAnchorElement>('a')?.focus({preventScroll:true}));
  }}>Показати ще ({Math.min(6,count-limit)}) <Icon name="plus" /></button>}</div>;
}
export default function CampaignShelf({ eyebrow, title, intro, items, href, linkText }: { eyebrow: string; title: string; intro?: string; items: CampaignItem[]; href: string; linkText: string }) {
  const [limit,setLimit] = useState(6);
  if (!items.length) return null;
  return <section className="cp-section container"><div className="cp-heading"><div><span className="cp-kicker">{eyebrow}</span><h2>{title}</h2></div><Link className="cp-underlink" href={href}>{linkText} <Icon name="arrow-right" /></Link></div>{intro && <p className="cp-shelf-intro">{intro}</p>}<div className="cp-cards">{items.slice(0,limit).map(item => <CampaignCard key={item.product.id} item={item} />)}</div><Pagination count={items.length} limit={limit} onMore={() => setLimit(value => value+6)} /></section>;
}
