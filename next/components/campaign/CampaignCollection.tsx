'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Icon from '@/components/storefront/Icon';
import { campaignHref, familyImage, collectionHref, type CampaignItem, type CampaignSettings } from '@/lib/campaigns';
import { money } from '@/lib/homepage-types';
import { responsive } from '@/lib/image';
import { matchesQuery, searchTerms } from '@/lib/product-search';
import { useReturnFocus } from '@/lib/use-return-focus';
import CampaignCard from './CampaignCard';
import { Pagination } from './CampaignShelf';

export default function CampaignCollection({ items, settings, proof }: { items: CampaignItem[]; settings: CampaignSettings; proof: ReactNode }) {
  const params = useSearchParams();
  const familyKey = settings.families[params.get('family') || ''] ? params.get('family')! : 'cars';
  const family = settings.families[familyKey] ?? settings.families.all;
  const budget = ['11000','14000','20000'].includes(params.get('budget') || '') ? params.get('budget')! : 'all';
  const mechanism = familyKey === 'cars' && ['lift','base'].includes(params.get('mechanism') || '') ? params.get('mechanism')! : 'all';
  const sort = ['price-asc','price-desc'].includes(params.get('sort') || '') ? params.get('sort')! : 'recommended';
  const query = params.get('q') || '';
  const [limit,setLimit] = useState(6), [selected,setSelected] = useState<number[]>([]), [notice,setNotice] = useState(''), [comparing,setComparing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useReturnFocus(comparing);
  const key = [familyKey,budget,mechanism,sort,query].join('|');
  useEffect(() => { setLimit(6); }, [key]);
  useEffect(() => { if (comparing) dialog.current?.showModal(); else dialog.current?.close(); }, [comparing]);
  const matches = useMemo(() => {
    const terms = searchTerms(query);
    const result = items.flatMap(item => {
      if ((!query && familyKey !== 'all' && item.family !== familyKey) || !matchesQuery(item.product,terms)) return [];
      const offers = item.offers.filter(offer => mechanism === 'all' || offer.lift === mechanism).sort((a,b) => a.price-b.price);
      const offer = offers[0], price = offer?.price ?? item.product.price;
      if (mechanism !== 'all' && !offer) return [];
      if (budget !== 'all' && (price === null || price > Number(budget))) return [];
      return [{item,offer,price}];
    });
    return sort === 'recommended' ? result : result.sort((a,b) => sort === 'price-asc' ? (a.price ?? Infinity)-(b.price ?? Infinity) : (b.price ?? -Infinity)-(a.price ?? -Infinity));
  }, [items,familyKey,budget,mechanism,sort,query]);
  function change(name: string, value: string) {
    const next = new URLSearchParams(params.toString());
    value ? next.set(name,value) : next.delete(name);
    if (name === 'family' && value !== 'cars') next.set('mechanism','all');
    history.pushState(null,'',`${location.pathname}?${next}${location.hash}`);
    setLimit(6);
  }
  function reset() {
    const next = new URLSearchParams(params.toString());
    for (const field of ['budget','mechanism','sort','q']) next.delete(field);
    history.pushState(null,'',`${location.pathname}?${next}${location.hash}`); setLimit(6);
  }
  function toggle(id: number) {
    if (!selected.includes(id) && selected.length === 3) { setNotice('Порівняймо не більше трьох моделей одночасно.'); return; }
    setNotice(''); setSelected(value => value.includes(id) ? value.filter(item => item !== id) : [...value,id]);
  }
  const image = familyImage(items,familyKey,family);
  const compared = selected.map(id => items.find(item => item.product.id === id)).filter((item): item is CampaignItem => !!item);
  return <><section className="cp-collection-hero container"><div><nav className="cp-breadcrumb" aria-label="Ви тут"><Link href="/campaigns">Для дитячої</Link><span>/</span><span>{family.label}</span></nav><span className="cp-kicker">ОБИРАЄ ДИТИНА. ПОРІВНЮЄТЕ ВИ.</span><h1 className="cp-multiline">{family.title}<br /><em>{family.accent}</em></h1><p>{family.intro}</p><a className="button button-dark" href="#selection">Перейти до моделей <Icon name="arrow-right" /></a></div>{image && <div className="cp-collection-visual"><img {...responsive(image.product.image,'(max-width: 800px) 90vw, 50vw')} alt={image.product.imageAlt || image.product.name} width="900" height="600" /><span className="cp-image-note">{family.note}</span></div>}</section>
    {proof}<section id="selection" className="cp-section container"><div className="cp-heading"><div><span className="cp-kicker">МЕБЛІ ДЛЯ ВАШОЇ ДИТЯЧОЇ</span><h2>Знайдемо те саме.</h2></div><p role="status" aria-live="polite">Знайдено моделей: {matches.length}</p></div>
      <form className="cp-filters" onSubmit={event => event.preventDefault()}><label>Що шукаємо?<select value={familyKey} onChange={event => change('family',event.target.value)}>{Object.entries(settings.families).map(([id,value]) => <option key={id} value={id}>{value.label}</option>)}</select></label><label>Бюджет<select value={budget} onChange={event => change('budget',event.target.value)}><option value="all">Будь-який</option><option value="11000">До 11 000 ₴</option><option value="14000">До 14 000 ₴</option><option value="20000">До 20 000 ₴</option></select></label><label>Комплектація<select value={mechanism} disabled={familyKey !== 'cars'} onChange={event => change('mechanism',event.target.value)}><option value="all">Усі варіанти</option><option value="lift">З підйомним механізмом</option><option value="base">Без підйомного механізму</option></select></label><label>Порядок<select value={sort} onChange={event => change('sort',event.target.value)}><option value="recommended">За колекцією</option><option value="price-asc">Від дешевших</option><option value="price-desc">Від дорожчих</option></select></label></form>
      <div className="cp-filter-summary"><span>{query ? `Пошук: «${query}»` : `${family.label} · ${budget === 'all' ? 'будь-який бюджет' : `до ${money(Number(budget))}`}`}</span><button type="button" className="cp-reset" onClick={reset}>Скинути фільтри</button></div>
      <div className="cp-cards">{matches.slice(0,limit).map(({item,offer}) => <CampaignCard key={item.product.id} item={item} offer={offer} compare selected={selected.includes(item.product.id)} onCompare={toggle} />)}</div><Pagination count={matches.length} limit={limit} onMore={() => setLimit(value => value+6)} />
      {!matches.length && <div className="cp-empty"><Icon name="search" /><h3>Трохи змінимо пошук?</h3><p>За цими умовами моделей немає. Спробуйте інший бюджет або комплектацію.</p><button type="button" className="button button-dark" onClick={reset}>Показати всі моделі</button></div>}
      {notice && <p role="status">{notice}</p>}{!!selected.length && <div className="cp-compare-bar"><span>Обрано для порівняння: <b>{selected.length}</b></span><button className="cp-reset" onClick={() => setSelected([])}>Прибрати всі</button><button type="button" className="button button-dark" onClick={event => { returnFocus.remember(event.currentTarget); setComparing(true); }}>Порівняти <Icon name="arrow-right" /></button></div>}
    </section><dialog ref={dialog} className="cp-dialog" aria-labelledby="cp-compare-title" onClose={() => setComparing(false)}><div className="cp-dialog__head"><div><span className="cp-kicker">ПОРУЧ ВИДНІШЕ</span><h2 id="cp-compare-title">Порівняння моделей</h2></div><button type="button" onClick={() => setComparing(false)} aria-label="Закрити порівняння"><Icon name="x" /></button></div><div className="cp-comparison"><table><caption className="sr-only">Розміри, комплектація та ціна обраних моделей</caption><thead><tr><th scope="col">Модель</th>{compared.map(item => <th scope="col" key={item.product.id}><img {...responsive(item.product.image,'150px')} alt="" width="150" height="110" /><br />{item.product.name}</th>)}</tr></thead><tbody>{['Розмір / орієнтир','Особливість','Початкова ціна','Ваш вибір'].map((label,index) => <tr key={label}><th scope="row">{label}</th>{compared.map(item => <td key={item.product.id}>{index === 0 ? item.measure : index === 1 ? item.feature : index === 2 ? item.product.price === null ? 'Ціну уточнюємо' : `від ${money(item.product.price)}` : <Link href={campaignHref(item)} onClick={() => { returnFocus.skip(); setComparing(false); }}>Обрати варіант →</Link>}</td>)}</tr>)}</tbody></table></div><p className="cp-preview-note">Порівняння показує базові ціни. Точна ціна й доступність залежать від комплектації; зовнішні габарити перевірте в описі моделі.</p></dialog></>;
}
