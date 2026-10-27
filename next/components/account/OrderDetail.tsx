import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { money } from '@/lib/homepage-types';
import { productUrl } from '@/lib/product-url';
import { orderStatus, plural, shortDate, type AccountOrderDetail } from '@/lib/account-types';
import { CopyTtn, ReorderButton } from './OrderActions';
import { PayForm } from './OrderCard';
import OrderTracker from './OrderTracker';
import { BankAccountDetails, BankPaymentQr } from '@/components/checkout/BankDetails';
import { bankDetailsHref } from '@/lib/rekvizyty';

/** html/src/components/account/order-detail.ejs */
export default function OrderDetail({ order, payFailed, guest = false }: { order: AccountOrderDetail; payFailed: boolean; guest?: boolean }) {
  const status = orderStatus(order.status);
  const eta = shortDate(order.delivery.eta);
  const title = order.status === 'shipped' ? `Їде до вас${eta ? ` · ${eta}` : ''}` : status.label;
  return <div className="account-order-detail">
    <section className="account-panel account-track-panel" aria-labelledby="track-title">
      <div className="account-panel-head">
        <div><span className="eyebrow">ДЕ ЗАРАЗ ЗАМОВЛЕННЯ</span><h2 id="track-title">{title}</h2></div>
        {order.delivery.ttn && <CopyTtn ttn={order.delivery.ttn} />}
      </div>
      {status.step >= 0 && <OrderTracker number={order.number} status={order.status} />}
    </section>

    {order.bankAccounts.length ? <section className="account-panel bank-details-card account-bank-details">
      <div className="bank-details-card-head"><div><span className="eyebrow">ОЧІКУЄ ОПЛАТИ</span><h2>Реквізити для оплати</h2></div></div>
      <BankPaymentQr account={order.bankAccounts[0]} amount={order.total} orderNumber={order.number} />
      {order.bankAccounts.map((account, index) => <BankAccountDetails key={index} account={account} orderNumber={order.number} />)}
      <div className="bank-details-notice"><Icon name="circle-alert" /><p>Вкажіть у призначенні платежу номер замовлення, щоб ми швидко знайшли ваш переказ. Сума до сплати: {money(order.total)}. <Link className="text-link" href={bankDetailsHref(order.number, order.total)}>Посилання на реквізити</Link>, щоб оплатити з іншого пристрою чи переслати.</p></div>
    </section> : null}

    <div className="account-detail-grid">
      <section className="account-panel" aria-labelledby="items-title">
        <div className="account-panel-head"><div><span className="eyebrow">У ЗАМОВЛЕННІ</span><h2 id="items-title">{order.items.length} {plural(order.items.length, ['позиція', 'позиції', 'позицій'])}</h2></div></div>
        <ul className="account-items">
          {order.items.map((item, index) => {
            const image = item.image && <img src={item.image} alt={item.name} width="96" height="96" loading="lazy" />;
            return <li key={index}>
              {item.slug ? <Link className="account-item-image" href={productUrl(item)}>{image}</Link> : <span className="account-item-image">{image}</span>}
              <div><h3>{item.slug ? <Link href={productUrl(item)}>{item.name}</Link> : item.name}</h3>{item.option && <small>{item.option}</small>}<small>{item.quantity} × {money(item.price)}</small></div>
              <strong>{money(item.total)}</strong>
            </li>;
          })}
        </ul>
        <div className="account-detail-actions">
          {guest ? (order.payable && <form action="/api/checkout/retry" method="post"><input type="hidden" name="returnTo" value="order" /><button className="button button-dark" type="submit">Оплатити замовлення <Icon name="credit-card" /></button></form>) : order.payable ? <PayForm number={order.number} className="button button-dark">Оплатити замовлення <Icon name="credit-card" /></PayForm> : <ReorderButton number={order.number} variant="detail" />}
          <Link className="button button-outline" href="/contacts">Питання щодо замовлення <Icon name="message-circle" /></Link>
        </div>
        {payFailed && <p className="commerce-error" role="status">Не вдалося почати оплату. Спробуйте ще раз трохи згодом або оберіть іншу дію.</p>}
      </section>
      <aside className="account-detail-aside">
        <section className="account-panel account-panel--cream">
          <h2 className="account-mini-title"><Icon name="map-pin" /> Доставка</h2>
          <p><strong>{order.delivery.title || 'Доставка'}</strong></p>
          {(order.delivery.city || order.delivery.line) && <p>{[order.delivery.city, order.delivery.line].filter(Boolean).join(', ')}</p>}
        </section>
        <section className="account-panel account-panel--cream">
          <h2 className="account-mini-title"><Icon name="credit-card" /> Оплата</h2>
          <p><strong>{order.payment || 'Спосіб оплати не вказано'}</strong></p>
          <p className={`account-paid${order.paid ? ' is-paid' : ''}`}><Icon name={order.paid ? 'circle-check' : 'clock'} /> {order.paid ? 'Оплачено' : 'Не оплачено'}</p>
        </section>
        <section className="account-panel account-panel--cream">
          <dl className="checkout-summary-totals account-totals">
            <div><dt>Меблі</dt><dd>{money(order.subtotal)}</dd></div>
            {order.discount > 0 && <div><dt>Знижка</dt><dd>−{money(order.discount)}</dd></div>}
            <div><dt>Доставка</dt><dd>{order.shipping ? money(order.shipping) : 'За тарифами перевізника'}</dd></div>
            <div><dt>Разом</dt><dd>{money(order.total)}</dd></div>
          </dl>
        </section>
      </aside>
    </div>
  </div>;
}
