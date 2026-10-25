'use client';
import { useEffect,useRef,useState,type ReactNode } from 'react';
import Link from 'next/link';
import { useConsent } from '@/components/consent/ConsentProvider';
import Icon from '@/components/storefront/Icon';
import { campaignHref,type CampaignItem } from '@/lib/campaigns';
import type { ProductOptions } from '@/lib/commerce-types';
import { fetchWithRetry } from '@/lib/fetch-retry';
import { money } from '@/lib/homepage-types';
import { responsive } from '@/lib/image';

const PLAN = 'bk-room-measurements-v1';
export default function RoomExperience({bases,children}: {bases: CampaignItem[];children: ReactNode}) {
  const [base,setBase] = useState(bases[0]?.product.id), [data,setData] = useState<ProductOptions|null>(null), [variantId,setVariantId] = useState(0);
  const [error,setError] = useState(''), [attempt,setAttempt] = useState(0), [wall,setWall] = useState(''), [depth,setDepth] = useState(''), [result,setResult] = useState('');
  const functional = useConsent().choices.functional, restoring = useRef(0);
  const item = bases.find(item => item.product.id === base) ?? bases[0];
  const productId = item?.product.id;
  useEffect(() => {
    if (!functional) return;
    try {
      const saved = JSON.parse(localStorage.getItem(PLAN) || 'null');
      if (saved && typeof saved.wall === 'number' && typeof saved.depth === 'number') {
        setWall(String(saved.wall)); setDepth(String(saved.depth));
        if (bases.some(item => item.product.id === saved.product)) { restoring.current = Number(saved.variant) || 0; setBase(saved.product); }
      }
    } catch { /* Saved measurements are optional. */ }
  }, [functional,bases]);
  useEffect(() => {
    if (!productId) return;
    const controller = new AbortController(); setData(null); setError(''); setVariantId(0);
    fetchWithRetry(`/api/products/${productId}/options`,{cache:'no-store',signal:controller.signal}).then(async response => {
      const value = await response.json(); if (!response.ok) throw new Error(value.error || 'Не вдалося завантажити кольори.'); return value as ProductOptions;
    }).then(options => {
      if (controller.signal.aborted) return;
      setData(options);
      const saved = options.variations.find(v => v.id === restoring.current && v.purchasable);
      restoring.current = 0;
      setVariantId(saved?.id ?? options.variations.find(v => v.purchasable)?.id ?? 0);
    }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити кольори.'); });
    return () => controller.abort();
  }, [productId,attempt]);
  if (!item) return <>{children}</>;
  const variant = data?.variations.find(v => v.id === variantId);
  const labelOf = (variation: ProductOptions['variations'][number]) => data?.attributes.map(attribute => {
    const value = variation.attributes[attribute.key];
    return attribute.options.find(option => option.value === value)?.label || 'На вибір';
  }).join(' · ') || 'Стандартна комплектація';
  const caption = `${item.product.name}${variant ? ' · '+labelOf(variant) : ''}`;
  const price = variant?.price ?? item.product.price;
  return <><section className="cp-room-choice" id="room-choice"><div className="container cp-room-choice__inner"><div><span className="cp-kicker">ПОЧНІМО З ВАШОГО КОЛЬОРУ</span><h2>Світла основа.<br /><em>Ваш характер.</em></h2><p>Оберіть корпус, а потім — поєднання фасадів.</p><div className="cp-room-bases" role="group" aria-label="Колір корпусу">{bases.map(value => <button type="button" key={value.product.id} aria-pressed={value.product.id === item.product.id} onClick={() => { restoring.current=0; setBase(value.product.id); setResult(''); }}><span style={{background:/дуб|тахо/i.test(value.product.name) ? '#ba9b6d' : '#f5f4ef'}} />{/білий|білому/i.test(value.product.name) ? 'Білий' : /дуб|тахо/i.test(value.product.name) ? 'Дуб Тахо' : value.product.name}</button>)}</div>
      {error ? <div className="commerce-error" role="alert"><p>{error}</p><button type="button" className="button button-outline" onClick={() => setAttempt(value=>value+1)}>Спробувати ще раз</button></div> : !data ? <p role="status">Завантажуємо кольори…</p> : <><label className="cp-label" htmlFor="room-finish">Колір фасадів / комплектація</label><select id="room-finish" value={variantId} disabled={!data.variations.length} onChange={event => { setVariantId(Number(event.target.value)); setResult(''); }}>{!variantId && <option value="0">Немає доступних варіантів</option>}{data.variations.map(value => <option key={value.id} value={value.id} disabled={!value.purchasable}>{labelOf(value)}{!value.purchasable ? ' — недоступно' : ''}</option>)}</select></>}
      <div className="cp-room-price"><strong>{price === null ? 'Ціну уточнюємо' : `${variant ? '' : 'від '}${money(price)}`}</strong><span>за обране поєднання</span></div>{variant?.purchasable ? <Link className="button button-dark" href={campaignHref(item)+`?v=${variant.id}`}>Роздивитися й замовити <Icon name="arrow-right" /></Link> : <Link className="button button-outline" href={campaignHref(item)}>Переглянути модель <Icon name="arrow-right" /></Link>}
    </div><figure><img {...responsive(variant?.image || item.product.image,'(max-width: 800px) 90vw, 55vw')} alt={caption} width="1024" height="687" /><figcaption>{caption}</figcaption></figure></div></section>{children}
    <section className="cp-section container cp-room-checklist"><div><span className="cp-kicker">НЕ ПОЧИНАЙМО З «МАЄ ВМІСТИТИСЯ»</span><h2>Три заміри.<br />Більше впевненості.</h2><p>Збережіть заміри кімнати й обране поєднання. Зовнішні габарити меблів та повну комплектацію уточніть перед замовленням.</p></div><form onSubmit={event => {
      event.preventDefault();
      const plan = {wall:Number(wall),depth:Number(depth),product:item.product.id,variant:variant?.id ?? 0};
      let saved = false;
      if (functional) { try { localStorage.setItem(PLAN,JSON.stringify(plan)); saved=true; } catch { /* Keep the displayed plan. */ } }
      setResult(`${saved ? 'Збережено в цьому браузері' : 'Ваші заміри на цій сторінці'}: стіна ${wall} см, вільна глибина ${depth} см. ${caption}. Заміри ще не підтверджують, що меблі вмістяться — перевірте зовнішні габарити й проходи.${!functional ? ' Щоб зберегти заміри між візитами, увімкніть функціональні cookie.' : ''}`);
    }}><div className="cp-measure-fields"><label>Ширина вільної стіни, см<input required type="number" min="1" max="2000" placeholder="Наприклад, 320" value={wall} onChange={event=>setWall(event.target.value)} /></label><label>Глибина вільної зони, см<input required type="number" min="1" max="2000" placeholder="Наприклад, 280" value={depth} onChange={event=>setDepth(event.target.value)} /></label></div><label className="cp-check"><input type="checkbox" required /> Врахую прохід, висування столу й відкривання дверцят</label><button className="button button-outline" type="submit">Зберегти мої заміри <Icon name="check" /></button><p className="cp-plan-result" role="status" aria-live="polite">{result}</p></form></section></>;
}
