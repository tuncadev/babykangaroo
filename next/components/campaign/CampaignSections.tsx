import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { responsive } from '@/lib/image';
import { collectionHref, familyImage, familyItems, type CampaignItem, type CampaignSettings } from '@/lib/campaigns';
import type { Business } from '@/lib/business';

export function Proof({ business }: { business: Business | null }) {
  return <div className="container"><div className="cp-proof" aria-label="Умови покупки"><div><Icon name="truck" /><span><b>До відділення — безкоштовно</b><small>Доставка Новою поштою</small></span></div><div><Icon name="package-check" /><span><b>Огляд при отриманні</b><small>Для оплати післяплатою</small></span></div>{business?.warrantyMonths ? <div><Icon name="shield-check" /><span><b>Гарантія {business.warrantyMonths} місяців</b><small>Від виробника {business.manufacturer.name}</small></span></div> : null}</div></div>;
}
export function Categories({ items, settings }: { items: CampaignItem[]; settings: CampaignSettings }) {
  return <section className="cp-section container"><div className="cp-heading"><div><span className="cp-kicker">ВІД ЛІЖКА ДО ОСТАННЬОЇ ПОЛИЧКИ</span><h2>Що ще потрібно дитячій?</h2></div><Link className="cp-underlink" href={collectionHref()}>Усі меблі <Icon name="arrow-right" /></Link></div><div className="cp-category-grid">{Object.entries(settings.families).filter(([key]) => key !== 'all' && familyItems(items,key).length).map(([key,family]) => {
    const image = familyImage(items,key,family);
    return <Link className="cp-category-card" key={key} href={collectionHref(key)}><span className="cp-category-card__image">{image?.product.image && <img {...responsive(image.product.image,'(max-width: 800px) 44vw, 24vw')} alt="" loading="lazy" width="300" height="210" />}</span><span className="cp-category-card__body"><b>{family.label}</b><small>Моделей: {familyItems(items,key).length}</small><Icon name="arrow-right" /></span></Link>;
  })}<Link className="cp-category-card cp-category-card--all" href={collectionHref()}><span className="cp-category-card__image"><Icon name="layout-grid" /><span>Уся дитяча.<br />У вашому стилі.</span></span><span className="cp-category-card__body"><b>Усі меблі</b><small>Моделей: {items.length}</small><Icon name="arrow-right" /></span></Link></div></section>;
}
export function Help({ business }: { business: Business | null }) {
  return <section className="cp-help container"><div><span className="cp-kicker">ОБИРАЄМО БЕЗ ПОСПІХУ</span><h2>Залишилися запитання?</h2><p>Допоможемо розібратися в розмірах, кольорах і комплектації.</p></div><a href={business?.email ? `mailto:${business.email}` : '/contacts'} className="button button-dark">Написати нам <Icon name="arrow-up-right" /></a></section>;
}
export function Faq({ business }: { business: Business | null }) {
  return <section className="cp-section container cp-faq"><div><span className="cp-kicker">ПЕРЕД ЗАМОВЛЕННЯМ</span><h2>Про важливе —<br />простими словами.</h2><p>Ще більше деталей — у розділі <Link href="/legal#payment-delivery">оплати й доставки</Link>.</p></div><div className="cp-faq__items">
    <details><summary>Що входить у вартість?<Icon name="plus" /></summary><p>Комплектація залежить від моделі й обраного варіанта. Перевірте опис і характеристики товару; додаткові опції показані окремо поруч із вибором комплектації.</p></details>
    <details><summary>Як доставляєте меблі?<Icon name="plus" /></summary><p>Новою поштою. Доставка до відділення безкоштовна; кур’єром до дверей — за тарифом перевізника. Термін відправлення конкретного кольору та комплектації уточнимо перед відправленням.</p></details>
    <details><summary>Чи можна оплатити при отриманні?<Icon name="plus" /></summary><p>Так, доступна післяплата з оглядом меблів у відділенні. Також можна оплатити карткою через monopay або переказом за реквізитами.</p></details>
    <details><summary>Як бути, якщо меблі не підійшли?<Icon name="plus" /></summary><p>Умови та порядок звернення описані на сторінці <Link href="/legal#returns-exchanges">«Обмін та повернення»</Link>. Зворотну доставку оплачує магазин.{business?.warrantyMonths ? ` На меблі діє гарантія виробника ${business.warrantyMonths} місяців.` : ''}</p></details>
  </div></section>;
}
export function Guide() {
  return <section className="cp-guide container"><div className="cp-heading"><div><span className="cp-kicker">ТРИ РЕЧІ ПЕРЕД ВИБОРОМ</span><h2>Щоб підійшло не лише на фото.</h2></div></div><div className="cp-guide__grid"><article><span>01</span><h3>Виміряйте місце</h3><p>Врахуйте зовнішні габарити меблів, проходи та відкривання дверцят чи ящиків. Для ліжка додатково перевірте розмір спального місця.</p></article><article><span>02</span><h3>Визначте комплектацію</h3><p>Колір, розмір і додаткові елементи залежать від моделі. Порівнюйте ціни однакових комплектацій, а не лише «від».</p></article><article><span>03</span><h3>Придивіться разом</h3><p>Покажіть дитині два-три дизайни. Розміри й деталі перевірите ви, а останнє слово про колір можна залишити їй.</p></article></div></section>;
}
