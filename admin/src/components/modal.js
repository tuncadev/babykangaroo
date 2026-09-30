import { icon, escapeHtml } from './ui.js';
import { field } from './blocks.js';

const configurations = {
  'new-product': { eyebrow: 'КАТАЛОГ', title: 'Новий товар', description: 'Структура форми для майбутнього Go-бекенду.', content: `${field('Назва товару', 'name', '', 'text')}${field('Артикул', 'sku', '', 'text')}<label class="form-field"><span>Категорія</span><select name="category"><option>Ліжка</option><option>Крісла</option><option>Столи</option></select></label><label class="form-field"><span>Короткий опис</span><textarea name="description" rows="3"></textarea></label>` },
  'new-order': { eyebrow: 'ЗАМОВЛЕННЯ', title: 'Нове замовлення', description: 'Ручне створення замовлення потребуватиме серверної перевірки цін і залишків.', content: `${field('Ім’я покупця', 'customer')}${field('Телефон', 'phone', '', 'tel')}<label class="form-field"><span>Товар</span><select name="product"><option>Ліжко Brooklyn</option><option>Ліжко Sofia</option><option>Ліжко Lavender</option></select></label><label class="form-field"><span>Кількість</span><input name="quantity" type="number" min="1" value="1"></label>` },
  'new-customer': { eyebrow: 'КЛІЄНТИ', title: 'Новий клієнт', description: 'Контактні дані в прототипі не зберігаються.', content: `${field('Ім’я та прізвище', 'name')}${field('Email', 'email', '', 'email')}${field('Телефон', 'phone', '', 'tel')}` },
  'stock-adjust': { eyebrow: 'ЗАЛИШКИ', title: 'Коригування залишку', description: 'У реальній системі кожна зміна матиме автора, причину й журнал.', content: `${field('Артикул варіанта', 'sku', 'VD-1042-01')}<label class="form-field"><span>Зміна кількості</span><input name="delta" type="number" value="1"></label><label class="form-field"><span>Причина</span><select name="reason"><option>Надходження</option><option>Інвентаризація</option><option>Пошкодження</option></select></label>` },
};

export function modal(name) {
  const config = configurations[name];
  if (!config) return '';
  return `<div class="modal-overlay" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal__header"><span class="eyebrow">${config.eyebrow}</span><button type="button" class="icon-button" data-action="close-modal" aria-label="Закрити">${icon('close')}</button></div><h2 id="modal-title">${escapeHtml(config.title)}</h2><p>${escapeHtml(config.description)}</p><form id="demo-form" class="modal__form">${config.content}<div class="modal__actions"><button type="button" class="button button--outline" data-action="close-modal">Скасувати</button><button type="submit" class="button button--dark">Зберегти демо</button></div></form></div></div>`;
}
