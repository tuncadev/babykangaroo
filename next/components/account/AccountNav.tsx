'use client';
import { useState } from 'react';
import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import { FavoritesCount } from '@/components/storefront/Storefront';
import { initials, type Customer } from '@/lib/account-types';
import { postAccount } from './account-forms';

export type AccountSection = 'overview' | 'orders' | 'wishlist' | 'addresses' | 'profile';

const sections: { id: AccountSection; label: string; icon: string; href: string }[] = [
  { id: 'overview', label: 'Огляд', icon: 'layout-dashboard', href: '/account' },
  { id: 'orders', label: 'Замовлення', icon: 'package', href: '/account/orders' },
  { id: 'wishlist', label: 'Обране', icon: 'heart', href: '/account/wishlist' },
  { id: 'addresses', label: 'Адреси', icon: 'map-pin', href: '/account/addresses' },
  { id: 'profile', label: 'Профіль', icon: 'user-round-cog', href: '/account/profile' },
];

/** html/src/components/account/nav.ejs; counts are added by the steps that bring orders and addresses. */
export default function AccountNav({ customer, current, counts = {} }: { customer: Customer; current: AccountSection; counts?: Partial<Record<AccountSection, number>> }) {
  const [leaving, setLeaving] = useState(false);
  async function logout() {
    setLeaving(true);
    await postAccount('logout').catch(() => undefined);
    location.assign('/account/login');
  }
  return <aside className="account-nav" aria-label="Розділи кабінету">
    <div className="account-nav-profile">
      <span className="account-avatar" aria-hidden="true">{initials(customer)}<i></i></span>
      <div><strong>{customer.firstName} {customer.lastName}</strong><small>{customer.email}</small></div>
    </div>
    <nav className="account-nav-links">
      {sections.map((item) => <Link key={item.id} href={item.href} className={item.id === current ? 'is-active' : ''} aria-current={item.id === current ? 'page' : undefined}>
        <Icon name={item.icon} /><span>{item.label}</span>
        {item.id === 'wishlist' ? <FavoritesCount /> : counts[item.id] ? <b>{counts[item.id]}</b> : null}
      </Link>)}
    </nav>
    <button className="account-nav-logout" type="button" onClick={logout} disabled={leaving}><Icon name="log-out" /><span>Вийти</span></button>
    <div className="account-nav-help">
      <span className="eyebrow">ПОТРІБНА ДОПОМОГА?</span>
      <p>Підкажемо з замовленням, доставкою чи вибором меблів.</p>
      <Link className="text-link" href="/contacts">Написати нам <Icon name="arrow-up-right" /></Link>
    </div>
  </aside>;
}
