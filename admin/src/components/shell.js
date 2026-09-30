import { icon, escapeHtml } from './ui.js';

export const navigation = [
  { title: 'Огляд', items: [{ id: 'dashboard', label: 'Панель керування', icon: 'grid' }] },
  { title: 'Крамниця', items: [
    { id: 'orders', label: 'Замовлення', icon: 'clipboard', count: '4' },
    { id: 'products', label: 'Товари', icon: 'box' },
    { id: 'inventory', label: 'Залишки', icon: 'layers' },
    { id: 'customers', label: 'Клієнти', icon: 'users' },
  ] },
  { title: 'Інтеграції', items: [
    { id: 'shipping', label: 'Доставка', icon: 'truck' },
    { id: 'payments', label: 'Оплата', icon: 'card' },
  ] },
];

export const labels = Object.fromEntries(navigation.flatMap((group) => group.items.map(({ id, label }) => [id, label])));

export function shell(page, content) {
  return `<div class="app-shell">
    <aside class="sidebar" id="sidebar" aria-label="Головна навігація">
      <a class="brand" href="#dashboard" aria-label="BabyKangaroo, головна панель"><span class="brand__mark">B<span>k</span><i>.</i></span><span class="brand__text"><strong>BabyKangaroo</strong><small>магазин дитячих меблів</small></span></a>
      <div class="sidebar__workspace"><span class="workspace-icon">BK</span><span><strong>Простір магазину</strong><small>${page === 'products' ? 'Каталог WooCommerce' : 'Статичний прототип'}</small></span>${icon('down', 15)}</div>
      <nav class="sidebar__nav">${navigation.map((group) => `<div class="nav-group"><p>${group.title}</p>${group.items.map((item) => `<a href="#${item.id}" class="nav-item ${page === item.id ? 'is-active' : ''}" ${page === item.id ? 'aria-current="page"' : ''}>${icon(item.icon, 19)}<span>${item.label}</span>${item.count ? `<b>${item.count}</b>` : ''}</a>`).join('')}</div>`).join('')}</nav>
      <div class="sidebar__bottom"><div class="sidebar__help"><span class="sidebar__help-icon">✳</span><strong>Ваша крамниця,<br>ваші правила</strong><p>Підготуйте всі процеси до запуску Go-бекенду.</p></div><div class="sidebar__profile">${'<span class="avatar avatar--dark">BK</span>'}<span><strong>Адміністратор</strong><small>Демо-режим</small></span>${icon('more', 18)}</div></div>
    </aside>
    <div class="workspace">
      <header class="topbar"><div class="topbar__left"><button class="icon-button mobile-menu" data-action="menu" aria-label="Відкрити меню">${icon('menu')}</button><span class="breadcrumb">Магазин</span>${icon('chevron', 14)}<strong>${escapeHtml(labels[page] ?? labels.dashboard)}</strong></div><div class="topbar__right"><span class="demo-pill"><span></span>${page === 'products' ? 'КАТАЛОГ' : 'ДЕМО-РЕЖИМ'}</span><button class="icon-button" data-action="notice" aria-label="Сповіщення">${icon('bell')}</button><span class="topbar__avatar">BK</span></div></header>
      <main class="main-content" id="main">${content}</main>
    </div>
    <div class="sidebar-backdrop" data-action="close-menu"></div>
    <div class="toast" role="status" aria-live="polite" id="toast"></div>
  </div>`;
}
