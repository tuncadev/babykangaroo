import { icon, heading, badge, escapeHtml } from '../components/ui.js';
import { sectionHeader, infoRow } from '../components/blocks.js';

const methods = [
  { id: 'mono', monogram: 'mono', name: 'monobank · monopay', description: 'Оплата карткою через захищену сторінку monobank.', color: 'black' },
  { id: 'liqpay', monogram: 'LiqPay', name: 'ПриватБанк · LiqPay', description: 'Оплата карткою через захищену сторінку LiqPay.', color: 'green' },
];

export function paymentsPage(state) {
  return `${heading('ІНТЕГРАЦІЇ / ОПЛАТА', 'Способи оплати', 'Контролюйте доступні покупцям способи та стан підключення.', '')}
    <div class="settings-layout"><div class="settings-main"><section class="panel settings-intro"><div class="settings-intro__icon">${icon('card', 22)}</div><div><h2>Приймайте оплату зручно</h2><p>Увімкніть потрібні способи після підключення мерчант-акаунтів і налаштування серверних ключів.</p></div></section>
      <div class="payment-methods">${methods.map((method) => `<section class="panel payment-method"><div class="payment-method__brand payment-method__brand--${method.color}">${method.monogram}</div><div class="payment-method__content"><div class="payment-method__title"><h2>${method.name}</h2>${badge(state.payments[method.id] ? 'Демо · увімкнено' : 'Демо · вимкнено', state.payments[method.id] ? 'success' : 'neutral')}</div><p>${method.description}</p><button class="text-link" data-action="payment-config">Налаштувати ${icon('arrow', 15)}</button></div><label class="switch"><input type="checkbox" data-payment="${method.id}" ${state.payments[method.id] ? 'checked' : ''} aria-label="Увімкнути ${escapeHtml(method.name)}"><span></span></label></section>`).join('')}</div>
      <section class="panel payment-flow">${sectionHeader('Як працює оплата')}<div class="flow-steps"><div><span>1</span><strong>Створення замовлення</strong><p>Сума й товари фіксуються на сервері.</p></div><div><span>2</span><strong>Перехід до банку</strong><p>Покупець сплачує на сторінці провайдера.</p></div><div><span>3</span><strong>Підтвердження</strong><p>Статус оновлюється після перевіреного повідомлення банку.</p></div></div></section>
    </div><div class="settings-side"><section class="panel note-card"><span class="eyebrow">БЕЗПЕКА</span><h3>Платіжні ключі — тільки на Go-сервері</h3><p>Адмінінтерфейс показуватиме стан підключення, але не розкриватиме секретні ключі в браузері.</p></section><section class="panel">${sectionHeader('Поточний стан')}<div class="info-list">${infoRow('Валюта', 'UAH · гривня')}${infoRow('Підключені способи', '0 із 2')}${infoRow('Тестове середовище', 'Буде налаштовано')}</div></section></div></div>`;
}
