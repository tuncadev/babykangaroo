'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import type { Category } from '@/lib/homepage-types';
export default function CtaTemplates({ categories }: { categories: Category[] }) {
  const [status, setStatus] = useState('Демонстраційна форма — підписка ще не підключена.');
  return (
<main id="main" className="bk-templates">
  <section className="bk-intro"><div className="bk-shell bk-intro__inner"><span className="bk-kicker">BABYKANGAROO PLAYGROUND / CTA 01—05</span><h1>Одне запрошення.<br /><em>П’ять настроїв.</em></h1><p>Від тихого нагадування до сміливого заклику — оберіть інтонацію, яка пасує вашій сторінці.</p><a href="#bk-cta-01">Гортати вниз <Icon name="arrow-down" /></a></div><span className="bk-intro__orbit" aria-hidden="true"></span></section>

  <section className="bk-template bk-cta bk-cta--capsule" id="bk-cta-01"><div className="bk-shell"><header className="bk-template__heading bk-template__heading--center"><span>01 / Капсула новин</span><h2>Ідеї для дитячої<br /><em>раз на місяць.</em></h2></header><div className="bk-cta-capsule"><Icon name="sparkles" className="bk-cta-capsule__icon" /><p>Без спаму — лише натхнення для затишної кімнати, нові композиції Viorina Deko та поради нашої команди.</p><form className="bk-cta-capsule__form" onSubmit={(event) => { event.preventDefault(); setStatus("Це демонстраційна форма. Підписка ще не підключена; email не надсилається."); }}><label className="sr-only" htmlFor="bk-cta-email">Email</label><input id="bk-cta-email" type="email" required placeholder="Ваш email" /><button className="bk-button bk-button--dark" type="submit">Підписатися <Icon name="arrow-up-right" /></button></form><p className="bk-cta-capsule__status" aria-live="polite">{status}</p></div></div></section>

  <section className="bk-template bk-cta bk-cta--split" id="bk-cta-02"><div className="bk-shell bk-cta-split"><div className="bk-cta-split__visual"><img src="/images/bed-lavender.jpeg" alt="" loading="lazy" /></div><div className="bk-cta-split__copy"><span>02 / Перше знайомство</span><h2>−10% на перше<br /><em>замовлення.</em></h2><p>Приклад оформлення акції. Промокод демонстраційний і не діє в магазині.</p><span className="bk-cta-split__code">KANGAROO10</span><a className="bk-button bk-button--light" href="/catalog-1">До каталогу <Icon name="arrow-up-right" /></a></div></div></section>

  <section className="bk-template bk-cta bk-cta--trust" id="bk-cta-03"><div className="bk-shell"><header className="bk-template__heading bk-template__heading--center"><span>03 / Чому нам довіряють</span><h2>Три причини обрати<br /><em>BabyKangaroo.</em></h2></header><div className="bk-cta-trust__grid"><article><Icon name="shield-check" /><h3>Перевірена якість</h3><p>Меблі Viorina Deko з увагою до безпеки дитячої кімнати.</p></article><article><Icon name="truck" /><h3>Доставка по Україні</h3><p>Пакуємо дбайливо й погоджуємо зручний час.</p></article><article><Icon name="heart-handshake" /><h3>Особиста консультація</h3><p>Допоможемо підібрати композицію під розмір кімнати.</p></article></div><a className="bk-button bk-button--light" href="/contacts">Написати нам <Icon name="arrow-up-right" /></a></div></section>

  <section className="bk-template bk-cta bk-cta--links" id="bk-cta-04"><div className="bk-shell"><header className="bk-template__heading"><div><span>04 / Куди прямуємо?</span><h2>Оберіть простір<br /><em>для натхнення.</em></h2></div></header><div className="bk-cta-links">{categories.map((category, i) => <Link key={category.id} href={`/catalog-1?category=${encodeURIComponent(category.slug)}`}><Icon name={['moon-star', 'blocks', 'armchair', 'cloud-moon'][i % 4]} /><span>{category.name}</span></Link>)}</div></div></section>

  <section className="bk-template bk-cta bk-cta--postcard" id="bk-cta-05"><div className="bk-shell bk-cta-postcard"><div className="bk-cta-postcard__copy"><span className="bk-cta-postcard__stamp">Viorina Deko</span><h2>Кімната,<br />що росте<br /><em>разом із дитиною.</em></h2><a className="bk-button bk-button--dark" href="/catalog-1">Почати добірку <Icon name="arrow-up-right" /></a></div><div className="bk-cta-postcard__visual"><img src="/images/room-gray.webp" alt="" loading="lazy" /></div></div></section>
</main>

  );
}
