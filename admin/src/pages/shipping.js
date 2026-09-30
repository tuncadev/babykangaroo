import { orders } from '../data/demo.js';
import { icon, heading, badge } from '../components/ui.js';
import { sectionHeader, infoRow } from '../components/blocks.js';

export function shippingPage() {
  return `${heading('ІНТЕГРАЦІЇ / ДОСТАВКА', 'Доставка', 'Налаштування перевізника та шлях кожного відправлення.', `<button class="button button--dark" data-action="demo-shipping-settings">${icon('settings', 17)} Налаштування</button>`)}
    <div class="shipping-layout"><div class="shipping-main">
      <section class="panel provider-card"><div class="provider-card__icon provider-card__icon--red">НП</div><div><span class="eyebrow">ПІДКЛЮЧЕНИЙ ПЕРЕВІЗНИК</span><h2>Нова пошта</h2><p>Відділення, поштомати й адресна доставка. Створення ТТН та відстеження будуть доступні після підключення Go API.</p></div>${badge('Демо', 'neutral')}</section>
      <section class="panel">${sectionHeader('Останні відправлення', `<a href="#orders" class="text-link">Перейти до замовлень ${icon('arrow', 15)}</a>`)}<div class="shipment-list">${orders.slice(0, 3).map((order) => `<div class="shipment-item"><span class="shipment-item__icon">${icon('truck', 19)}</span><div><strong>#${order.id} · ${order.customer}</strong><small>${order.shipping}</small></div><span>${badge(order.fulfillment, order.fulfillment === 'Передано перевізнику' ? 'success' : 'neutral')}<small>${order.tracking}</small></span></div>`).join('')}</div></section>
    </div><div class="shipping-side"><section class="panel steps-card">${sectionHeader('Шлях замовлення')}<ol><li><span>01</span><div><strong>Покупець обирає доставку</strong><p>Місто та відділення з довідника перевізника.</p></div></li><li><span>02</span><div><strong>Команда готує відправлення</strong><p>ТТН створюється після підтвердження замовлення.</p></div></li><li><span>03</span><div><strong>Відстеження в кабінеті</strong><p>Статус доставки видно покупцю й адміністратору.</p></div></li></ol></section><section class="panel note-card"><span class="eyebrow">МАЙБУТНЄ ПІДКЛЮЧЕННЯ</span><h3>Ключ API зберігатиметься на сервері</h3><p>У статичному прототипі немає форми для справжнього ключа та жодного запиту до Нової пошти.</p></section></div></div>`;
}
