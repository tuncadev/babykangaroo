'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import type { AccountOrder } from '@/lib/account-types';
import OrderCard, { orderGroup } from './OrderCard';

type Filter = 'all' | 'active' | 'completed' | 'cancelled';

/** html/src/components/account/orders.ejs: filter chips over the customer's orders. */
export default function OrdersList({ orders }: { orders: AccountOrder[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const count = (group: Filter) => (group === 'all' ? orders.length : orders.filter((order) => orderGroup(order.status) === group).length);
  const groups: { id: Filter; label: string }[] = [{ id: 'all', label: 'Усі' }, { id: 'active', label: 'Активні' }, { id: 'completed', label: 'Отримані' }, { id: 'cancelled', label: 'Скасовані' }];
  const visible = orders.filter((order) => filter === 'all' || orderGroup(order.status) === filter);
  if (!orders.length) return <div className="account-empty">
    <Icon name="package" />
    <h3>Замовлень поки немає</h3>
    <p>Тут з’являться замовлення, які ви оформите, увійшовши до кабінету.</p>
    <Link className="button button-dark" href="/catalog-1">До каталогу <Icon name="arrow-right" /></Link>
  </div>;
  return <div className="account-orders">
    <div className="account-chips" role="group" aria-label="Фільтр замовлень">
      {groups.map((group) => <button key={group.id} type="button" className={filter === group.id ? 'is-active' : ''} aria-pressed={filter === group.id} onClick={() => setFilter(group.id)}>{group.label} <b>{count(group.id)}</b></button>)}
    </div>
    <div className="account-order-list">{visible.map((order) => <OrderCard key={order.id} order={order} />)}</div>
    {!visible.length && <div className="account-empty">
      <Icon name="package" />
      <h3>Тут поки порожньо</h3>
      <p>У цій добірці немає замовлень. Перегляньте всі або загляньте в каталог.</p>
      <button className="button button-outline" type="button" onClick={() => setFilter('all')}>Показати всі</button>
    </div>}
  </div>;
}
