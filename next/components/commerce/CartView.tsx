'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useCommerce } from './CommerceProvider';
import { currency } from '@/lib/commerce-types';
import Icon from '@/components/storefront/Icon';
import { responsive, SIZES } from '@/lib/image';
import { packages } from '@/components/checkout/CheckoutSummary';
export default function CartView({ compact = false }: { compact?: boolean }) {
  const { cart, busy, cartReady, error, refresh, mutate, closeCart } = useCommerce();
  const [confirmClear, setConfirmClear] = useState(false);
  return <div className={`bk-cart${compact ? ' bk-cart--compact' : ''}`} aria-busy={busy}>
    {error && <div className="commerce-error" role="alert"><p>{error}</p><button disabled={busy} onClick={() => void refresh()}>Оновити кошик</button></div>}
    {!cartReady && <p role="status">Завантажуємо кошик…</p>}
    {cart && !cart.items.length && <div className="cart-empty"><Icon name="shopping-bag" /><h2>У кошику поки порожньо</h2><p>Знайдіть меблі для дитячої кімнати — ми збережемо ваш вибір тут.</p><Link href="/#collection" className="button button-dark" onClick={() => closeCart(false)}>Переглянути меблі <Icon name="arrow-right" /></Link></div>}
    {!!cart?.items.length && <><div className="bk-cart__items">{cart.items.map((item) => <article className="bk-cart__item" key={item.key}>
      {item.image && (item.href ? <Link href={item.href} className="bk-cart__thumb" onClick={() => closeCart(false)} tabIndex={-1} aria-hidden="true"><img {...responsive(item.image, SIZES.thumb)} alt="" width="120" height="120" loading="lazy" /></Link> : <img {...responsive(item.image, SIZES.thumb)} alt={item.name} width="120" height="120" loading="lazy" />)}
      <div className="bk-cart__details"><h3>{item.href ? <Link href={item.href} onClick={() => closeCart(false)}>{item.name}</Link> : item.name}</h3><dl>{item.variation.map((value) => <div key={value.attribute}><dt>{value.attribute}:</dt><dd>{value.value}</dd></div>)}{item.details.map((detail, index) => <div key={`detail-${index}`}><dt>{detail.key}:</dt><dd>{detail.value}</dd></div>)}</dl><p className="bk-cart__unit">{currency(item.unitPrice, item.currency, item.minorUnit)} / шт.</p>
        <div className="bk-cart__actions"><div className="bk-quantity" role="group" aria-label={`Кількість: ${item.name}`}><button disabled={busy || !item.editable || item.quantity - item.multiple < item.minimum} aria-label={`Зменшити кількість ${item.name}`} onClick={() => void mutate({ action:'update',key:item.key,quantity:item.quantity - item.multiple })}>−</button><span aria-live="polite">{item.quantity}</span><button disabled={busy || !item.editable || item.quantity + item.multiple > item.maximum} aria-label={`Збільшити кількість ${item.name}`} onClick={() => void mutate({ action:'update',key:item.key,quantity:item.quantity + item.multiple })}>+</button></div><button className="bk-cart__remove" disabled={busy} onClick={() => void mutate({ action:'remove',key:item.key })}>Прибрати</button></div>
      </div><strong className="bk-cart__line">{currency(item.lineTotal,item.currency,item.minorUnit)}</strong>
    </article>)}</div>
    <aside className="bk-cart__summary"><h2>Підсумок</h2><dl><div><dt>Товари</dt><dd>{currency(cart.subtotal,cart.currency,cart.minorUnit)}</dd></div>{Number(cart.discount) > 0 && <div><dt>Знижка</dt><dd>−{currency(cart.discount,cart.currency,cart.minorUnit)}</dd></div>}{Number(cart.tax) > 0 && <div><dt>Податки</dt><dd>{currency(cart.tax,cart.currency,cart.minorUnit)}</dd></div>}{cart.parcel && <div><dt>Посилка</dt><dd>{packages(cart.parcel.boxes, cart.parcel.weight)}</dd></div>}{cart.needsShipping && <div><dt>Доставка</dt><dd>{cart.shipping === null ? 'Після вказання адреси' : currency(cart.shipping,cart.currency,cart.minorUnit)}</dd></div>}<div className="bk-cart__total"><dt>Поточна сума</dt><dd>{currency(cart.total,cart.currency,cart.minorUnit)}</dd></div></dl>
      {compact ? <Link href="/cart" className="button button-dark" onClick={() => closeCart(false)}>Перейти до кошика <Icon name="arrow-right" /></Link> : <><Link href="/checkout" className="button button-dark">Перейти до оформлення <Icon name="arrow-right" /></Link><Link href="/#collection" className="button button-outline">Продовжити вибір <Icon name="arrow-right" /></Link></>}
      {!compact && <div className="bk-cart__clear">{confirmClear ? <><p>Прибрати всі товари з кошика?</p><button disabled={busy} onClick={async () => { if (await mutate({ action:'clear' })) setConfirmClear(false); }}>Так, очистити</button><button onClick={() => setConfirmClear(false)}>Залишити</button></> : <button disabled={busy} onClick={() => setConfirmClear(true)}>Очистити кошик</button>}</div>}
    </aside></>}
  </div>;
}
