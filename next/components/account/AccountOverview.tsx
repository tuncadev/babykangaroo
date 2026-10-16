import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { money } from '@/lib/homepage-types';
import { ACTIVE_STATUSES, addressLine, orderDate, plural, shortDate, type AccountAddress, type Customer, type OrderSummary } from '@/lib/account-types';
import AccountWishlist, { FavoriteTotal } from './AccountWishlist';
import { CopyTtn } from './OrderActions';
import { orderHref } from './OrderCard';
import OrderStatus from './OrderStatus';
import OrderTracker from './OrderTracker';

/** html/src/components/account/overview.ejs with the customer's real orders and saved addresses. */
export default function AccountOverview({ customer, summary, addresses }: { customer: Customer; summary: OrderSummary; addresses: AccountAddress[] }) {
  const home = addresses.find((address) => address.isDefault);
  const active = summary.orders.find((order) => ACTIVE_STATUSES.includes(order.status));
  const thumbs = active?.items.filter((item) => item.image).slice(0, 3) ?? [];
  return <div className="account-overview">
    {active ? <section className="account-pouch" aria-labelledby="pouch-title">
      <div className="account-pouch-head">
        <div>
          <span className="eyebrow">АКТИВНЕ ЗАМОВЛЕННЯ · {active.number}</span>
          <h2 id="pouch-title">Ваші меблі вже стрибають до вас<span className="red-dot">.</span></h2>
          {active.delivery.eta ? <p>Очікувана доставка <strong>{shortDate(active.delivery.eta)}</strong>{active.delivery.title && ` · ${active.delivery.title}`}{active.delivery.city && `, ${active.delivery.city}`}</p>
            : active.delivery.title && <p>Доставка: <strong>{active.delivery.title}</strong>{active.delivery.city && ` · ${active.delivery.city}`}{active.delivery.line && `, ${active.delivery.line}`}</p>}
        </div>
        {thumbs.length > 0 && <div className="account-pouch-thumbs" aria-hidden="true">{thumbs.map((item, index) => <img key={index} src={item.image} alt="" width="72" height="72" />)}</div>}
      </div>
      <OrderTracker number={active.number} status={active.status} />
      <div className="account-pouch-foot">
        {active.delivery.ttn && <CopyTtn ttn={active.delivery.ttn} />}
        <Link className="button button-primary" href={orderHref(active.number)}>Деталі замовлення <Icon name="arrow-right" /></Link>
      </div>
      <span className="account-pouch-mark" aria-hidden="true">Kangaroo</span>
    </section> : <section className="account-pouch account-pouch--empty" aria-labelledby="pouch-title">
      <span className="eyebrow">ЗАРАЗ ТУТ ТИХЕНЬКО</span>
      <h2 id="pouch-title">Активних замовлень немає<span className="red-dot">.</span></h2>
      <p>Коли ви оформите замовлення, тут з’явиться його шлях до вашої дитячої.</p>
      <Link className="button button-primary" href="/catalog-1">До каталогу <Icon name="arrow-right" /></Link>
      <span className="account-pouch-mark" aria-hidden="true">Kangaroo</span>
    </section>}

    <ul className="account-stats" aria-label="Коротко про кабінет">
      <li><Link href="/account/orders"><span className="account-stat-icon"><Icon name="package" /></span><strong>{summary.total}</strong><small>{plural(summary.total, ['замовлення', 'замовлення', 'замовлень'])}</small></Link></li>
      <li><Link href="/account/orders"><span className="account-stat-icon account-stat-icon--navy"><Icon name="truck" /></span><strong>{summary.inTransit}</strong><small>в дорозі</small></Link></li>
      <li><Link href="/account/wishlist"><span className="account-stat-icon account-stat-icon--red"><Icon name="heart" /></span><strong><FavoriteTotal /></strong><small>в обраному</small></Link></li>
      <li><Link href="/account/addresses"><span className="account-stat-icon account-stat-icon--cream"><Icon name="map-pin" /></span><strong>{addresses.length}</strong><small>{plural(addresses.length, ['адреса', 'адреси', 'адрес'])}</small></Link></li>
    </ul>

    <div className="account-overview-grid">
      <section className="account-panel" aria-labelledby="recent-title">
        <div className="account-panel-head"><div><span className="eyebrow">ІСТОРІЯ</span><h2 id="recent-title">Останні замовлення</h2></div>{summary.total > 0 && <Link className="text-link" href="/account/orders">Усі <Icon name="arrow-up-right" /></Link>}</div>
        {summary.orders.length ? <ul className="account-recent">
          {summary.orders.slice(0, 3).map((order) => <li key={order.id}><Link href={orderHref(order.number)}>
            {order.items[0]?.image ? <img src={order.items[0].image} alt="" width="52" height="52" loading="lazy" /> : <span aria-hidden="true"></span>}
            <span><strong>{order.number}</strong><small>{orderDate(order.date)}</small></span>
            <OrderStatus status={order.status} />
            <b>{money(order.total)}</b>
          </Link></li>)}
        </ul> : <p className="account-hero-lead">Тут з’являться замовлення, які ви оформите, увійшовши до кабінету.</p>}
      </section>
      <section className="account-panel account-panel--cream" aria-labelledby="details-title">
        <div className="account-panel-head"><div><span className="eyebrow">ДЛЯ ШВИДКОГО ОФОРМЛЕННЯ</span><h2 id="details-title">Ваші дані</h2></div><Link className="text-link" href="/account/profile">Змінити <Icon name="pencil" /></Link></div>
        <dl className="account-details">
          <div><dt><Icon name="user-round" /> Отримувач</dt><dd>{customer.firstName} {customer.lastName}</dd></div>
          <div><dt><Icon name="phone" /> Телефон</dt><dd>{customer.phone || 'Не вказано'}</dd></div>
          <div><dt><Icon name="mail" /> Email</dt><dd>{customer.email}</dd></div>
          {home && <div><dt><Icon name="map-pin" /> Основна адреса</dt><dd>{home.city}, {addressLine(home)}</dd></div>}
        </dl>
        <p className="account-details-note"><Icon name="sparkles" /> Ці дані підставлятимуться в оформлення замовлення автоматично.</p>
      </section>
    </div>

    <section className="account-panel account-wish-strip" aria-labelledby="wish-title">
      <div className="account-panel-head"><div><span className="eyebrow">ВИ ПРИДИВЛЯЛИСЯ</span><h2 id="wish-title">Обране чекає на вас</h2></div><Link className="text-link" href="/account/wishlist">Усе обране <Icon name="arrow-up-right" /></Link></div>
      <AccountWishlist limit={4} />
    </section>
  </div>;
}
