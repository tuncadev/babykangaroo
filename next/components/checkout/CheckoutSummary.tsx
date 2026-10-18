'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { currency } from '@/lib/commerce-types';
function count(quantity: number) {
  const last = quantity % 10, lastTwo = quantity % 100;
  return `${quantity} ${last === 1 && lastTwo !== 11 ? 'товар' : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'товари' : 'товарів'}`;
}
/** «3 місця · 80 кг» for the shipping boxes. */
export function packages(boxes: number, weight: number) {
  const last = boxes % 10, lastTwo = boxes % 100;
  const word = last === 1 && lastTwo !== 11 ? 'місце' : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'місця' : 'місць';
  return `${boxes} ${word} · ${weight.toLocaleString('uk-UA', { maximumFractionDigits: 1 })} кг`;
}
/** Order aside of the delivery and payment steps, from the live WooCommerce cart. Door delivery adds the courier fee to the total. */
export default function CheckoutSummary({ eyebrow, className = '', courier = false, children }: { eyebrow: string; className?: string; courier?: boolean; children?: ReactNode }) {
  const { cart } = useCommerce();
  const money = (value: string) => cart ? currency(value, cart.currency, cart.minorUnit) : '—';
  // The door-delivery fee is added to the order on placement (babykangaroo-nova-poshta CourierFee).
  const fee = courier && cart ? cart.courierFee * 10 ** cart.minorUnit : 0;
  const shipping = cart?.shipping && Number(cart.shipping) > 0 ? money(cart.shipping) : fee ? money(String(fee)) : 'Безкоштовно';
  return <aside className={`checkout-summary ${className}`.trim()}>
    <div className="checkout-summary-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{count(cart?.itemCount ?? 0)}</h2></div><Link href="/cart">Редагувати</Link></div>
    <div className="checkout-summary-items">{cart?.items.map((item) => <article className="checkout-summary-item" key={item.key}>
      {item.image ? <img src={item.image} alt={item.name} /> : <span />}
      <div><span>{item.variation.map((value) => value.value).join(' · ')}</span><strong>{item.name}</strong><small>{item.quantity} × {money(item.unitPrice)}</small></div>
      <strong>{money(item.lineTotal)}</strong>
    </article>)}</div>
    <dl className="checkout-summary-totals">
      <div><dt>Разом</dt><dd>{cart ? money(cart.subtotal) : '—'}</dd></div>
      {cart && Number(cart.discount) > 0 && <div><dt>Знижка</dt><dd>−{money(cart.discount)}</dd></div>}
      <div><dt>Доставка</dt><dd>{shipping}</dd></div>
      <div><dt>До сплати</dt><dd>{cart ? money(String(Number(cart.total) + fee)) : '—'}</dd></div>
    </dl>
    {children}
  </aside>;
}
