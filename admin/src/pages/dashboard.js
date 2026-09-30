import { products, orders, stockRows } from '../data/demo.js';
import { icon, badge, heading, paymentBadge, escapeHtml } from '../components/ui.js';
import { statCard, sectionHeader, table, productIdentity, customerIdentity } from '../components/blocks.js';

export function dashboardPage() {
  const latest = orders.slice(0, 3).map((order) => `<tr><td><a href="#orders" data-order="${order.id}" class="table-link">#${order.id}</a><small>${order.date}</small></td><td>${customerIdentity(order)}</td><td>${paymentBadge(order.payment)}</td><td><strong>${order.total}</strong></td><td><a href="#orders" data-order="${order.id}" class="row-arrow" aria-label="Відкрити замовлення ${order.id}">${icon('arrow', 18)}</a></td></tr>`);
  const low = stockRows.filter((row) => row.available <= row.threshold).slice(0, 3);
  return `${heading('СЕРЕДА, 30 ВЕРЕСНЯ 2026', 'Добрий ранок, командо', 'Усе важливе для вашої крамниці — в одному місці.', `<a class="button button--dark" href="#orders">Перейти до замовлень ${icon('arrow', 17)}</a>`)}
    <div class="overview-grid">
      ${statCard({ label: 'Продажі сьогодні', value: '26 400 ₴', meta: 'Демонстраційні дані', iconName: 'card' })}
      ${statCard({ label: 'Нові замовлення', value: '04', meta: '2 очікують вашої уваги', iconName: 'clipboard', tone: 'peach' })}
      ${statCard({ label: 'Активні товари', value: '03', meta: '1 чернетка в каталозі', iconName: 'box', tone: 'lilac' })}
      ${statCard({ label: 'Низький залишок', value: '03', meta: 'Перевірте варіанти', iconName: 'alert', tone: 'sage' })}
    </div>
    <div class="dashboard-columns"><div class="dashboard-main">
      <section class="panel">${sectionHeader('Останні замовлення', `<a class="text-link" href="#orders">Усі замовлення ${icon('arrow', 15)}</a>`)}${table(['Замовлення', 'Клієнт', 'Оплата', 'Сума', ''], latest, 'orders-table')}</section>
      <section class="panel">${sectionHeader('Потребують уваги', `<a class="text-link" href="#inventory">Усі залишки ${icon('arrow', 15)}</a>`)}<div class="attention-list">${low.map((row) => `<a href="#inventory" class="attention-item">${productIdentity({ ...row, name: row.product }, row.variant)}<span>${badge(row.available === 0 ? 'Немає' : `${row.available} шт.`, row.available === 0 ? 'danger' : 'warning')}${icon('chevron', 16)}</span></a>`).join('')}</div></section>
    </div><div class="dashboard-side">
      <section class="welcome-card"><span class="eyebrow">ВІД BABYKANGAROO</span><h2>Турбота в кожній деталі<span>.</span></h2><p>Місце, де каталог, замовлення й доставка працюють разом — від першого кліку до дитячої кімнати.</p><a href="#products">Керувати каталогом ${icon('arrow', 17)}</a><img src="/images/bed-sofia.webp" alt="Дитяче ліжко Sofia" /></section>
      <section class="panel quick-panel">${sectionHeader('Швидкі дії')}<a href="#products">${icon('plus', 17)} Додати товар ${icon('arrow', 16)}</a><a href="#shipping">${icon('truck', 17)} Відправлення ${icon('arrow', 16)}</a><a href="#payments">${icon('card', 17)} Способи оплати ${icon('arrow', 16)}</a></section>
    </div></div>`;
}
