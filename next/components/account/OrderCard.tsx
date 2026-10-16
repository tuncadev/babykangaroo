import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { money } from '@/lib/homepage-types';
import { orderDate, plural, shortDate, type AccountOrder } from '@/lib/account-types';
import { CopyTtn, ReorderButton } from './OrderActions';
import OrderStatus from './OrderStatus';

export const orderHref = (number: string) => `/account/orders/${encodeURIComponent(number)}`;
export const orderGroup = (status: string) => (status === 'completed' ? 'completed' : ['cancelled', 'failed', 'refunded'].includes(status) ? 'cancelled' : 'active');

/** Form POST that starts a new online payment attempt for an unpaid order. */
export function PayForm({ number, className, children }: { number: string; className: string; children: React.ReactNode }) {
  return <form action="/api/account/orders/pay" method="post" className="order-pay-form"><input type="hidden" name="number" value={number} /><button className={className} type="submit">{children}</button></form>;
}

/** html/src/components/account/order-card.ejs */
export default function OrderCard({ order }: { order: AccountOrder }) {
  const pieces = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const group = orderGroup(order.status);
  const note = group === 'cancelled' ? 'Замовлення скасовано' : order.status === 'completed' ? 'Замовлення отримано' : order.delivery.eta ? `Очікуємо ${shortDate(order.delivery.eta)}` : '';
  return <article className={`order-card${group === 'cancelled' ? ' is-cancelled' : ''}`}>
    <header className="order-card-head">
      <div><h3><Link href={orderHref(order.number)}>{order.number}</Link></h3><small>від {orderDate(order.date)}</small></div>
      <OrderStatus status={order.status} />
    </header>
    <div className="order-card-body">
      <div className="order-thumbs" aria-hidden="true">{order.items.filter((item) => item.image).slice(0, 3).map((item, index) => <img key={index} src={item.image} alt="" width="64" height="64" loading="lazy" />)}</div>
      <div className="order-card-items">
        <p>{order.items.map((item) => item.name).join(', ')}</p>
        <small>{pieces} {plural(pieces, ['товар', 'товари', 'товарів'])}{order.delivery.title && ` · ${order.delivery.title}`}{order.delivery.city && `, ${order.delivery.city}`}</small>
      </div>
      <div className="order-card-total"><small>Разом</small><strong>{money(order.total)}</strong></div>
    </div>
    <footer className="order-card-actions">
      {order.status === 'shipped' && order.delivery.ttn ? <CopyTtn ttn={order.delivery.ttn} />
        : order.payable ? <PayForm number={order.number} className="order-ttn"><Icon name="credit-card" /><span>Оплатити замовлення</span></PayForm>
        : <span className="order-card-note">{note}</span>}
      <div>
        {!order.payable && <ReorderButton number={order.number} variant="card" />}
        <Link className="order-action order-action--dark" href={orderHref(order.number)}>Деталі <Icon name="arrow-right" /></Link>
      </div>
    </footer>
  </article>;
}
