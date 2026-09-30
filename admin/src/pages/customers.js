import { customers } from '../data/demo.js';
import { icon, heading, badge, emptyState, escapeHtml } from '../components/ui.js';
import { table, toolbar, customerIdentity, statCard } from '../components/blocks.js';

export function customersPage(state) {
  const filtered = customers.filter((customer) => `${customer.name} ${customer.email} ${customer.phone}`.toLowerCase().includes(state.search.toLowerCase()));
  return `${heading('КЛІЄНТИ / ОБЛІКОВІ ЗАПИСИ', 'Клієнти', 'Профілі, контакти та історія замовлень в одному місці.', `<button class="button button--dark" data-action="new-customer">${icon('plus', 17)} Додати клієнта</button>`)}
    <div class="overview-grid overview-grid--three">${statCard({ label: 'Усього клієнтів', value: '04', meta: 'Демо-профілі', iconName: 'users' })}${statCard({ label: 'Нові цього місяця', value: '03', meta: 'Вересень 2026', iconName: 'plus', tone: 'peach' })}${statCard({ label: 'Повторні покупки', value: '02', meta: 'Покупці з 2+ замовленнями', iconName: 'check', tone: 'sage' })}</div>
    <section class="panel panel--table">${toolbar('Ім’я, email або телефон', state.search)}${filtered.length ? table(['Клієнт', 'Телефон', 'Замовлень', 'Витрачено', 'Створено', 'Тип', ''], filtered.map((customer) => `<tr><td>${customerIdentity(customer)}</td><td>${escapeHtml(customer.phone)}</td><td>${customer.orders}</td><td><strong>${customer.spent}</strong></td><td>${customer.joined}</td><td>${badge(customer.type, customer.type === 'Постійний' ? 'success' : 'neutral')}</td><td><button class="row-arrow" data-action="customer-info" aria-label="Переглянути ${escapeHtml(customer.name)}">${icon('chevron', 17)}</button></td></tr>`)) : emptyState()}<div class="table-footer">Показано ${filtered.length} із ${customers.length} клієнтів <span>Демонстраційні дані</span></div></section>`;
}
