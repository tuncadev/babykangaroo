import { campaignProducts } from '../../data/campaign-catalog.js';
import { escapeHtml, refreshIcons, openDialog, toast } from './ui.js';

export const money = value => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 0 }).format(value)} ₴`;
export const productById = id => campaignProducts.find(item => item.id === id);
export const variantById = id => campaignProducts.flatMap(item => item.variants.map(variant => ({ ...variant, model: item.id }))).find(item => item.id === id);
export const productHref = (item, variant) => `/campaign-product.html?model=${encodeURIComponent(item.id)}${variant ? `&variant=${encodeURIComponent(variant.id)}` : ''}`;
const KEY = 'bk-campaign-static-v1';
let cart = [], favorites = [];
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  cart = (Array.isArray(saved.cart) ? saved.cart : []).filter(line => variantById(line.id) && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 20);
  favorites = (Array.isArray(saved.favorites) ? saved.favorites : []).filter(id => productById(id));
} catch { /* Static browsing works without browser storage. */ }

export function previewEvent(name, detail = {}) {
  // Local review evidence only. Never send preview activity to GTM, Meta, WordPress or a live shop.
  window.bkCampaignPreviewEvents ||= [];
  window.bkCampaignPreviewEvents.push({ name, ...detail });
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ cart, favorites })); } catch { /* In-memory cart remains usable. */ }
  updateCounts();
}

export function updateCounts() {
  const count = cart.reduce((total, line) => total + line.quantity, 0);
  document.querySelectorAll('[data-cart-count]').forEach(el => { el.textContent = count; });
  document.querySelectorAll('[data-favorites-count]').forEach(el => { el.textContent = favorites.length; });
  document.querySelectorAll('[data-panel]').forEach(el => el.setAttribute('aria-label', `${el.dataset.panel === 'cart' ? 'Кошик' : 'Обране'}, ${el.dataset.panel === 'cart' ? count : favorites.length}`));
  document.querySelectorAll('[data-cp-save]').forEach(el => el.setAttribute('aria-pressed', String(favorites.includes(el.dataset.cpSave))));
}

export function addToCart(id) {
  const variant = variantById(id);
  if (!variant) return;
  const line = cart.find(item => item.id === id);
  if (line) line.quantity = Math.min(20, line.quantity + 1);
  else cart.push({ id, quantity: 1 });
  save();
  previewEvent('add_to_cart', { model: variant.model, variant: id, value: variant.price });
  showPanel('cart');
}

function lineHtml(line) {
  const variant = variantById(line.id), product = productById(variant.model);
  return `<article class="cp-cart-line"><a href="${productHref(product, variant)}"><img src="${variant.image}" alt="${escapeHtml(product.name)}" /></a><div><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(variant.label)}</p><strong>${money(variant.price * line.quantity)}</strong><div class="cp-cart-actions"><button type="button" data-cp-quantity="${variant.id}" data-delta="-1" aria-label="Зменшити кількість ${escapeHtml(product.name)}" ${line.quantity === 1 ? 'disabled' : ''}>−</button><span>${line.quantity}</span><button type="button" data-cp-quantity="${variant.id}" data-delta="1" aria-label="Збільшити кількість ${escapeHtml(product.name)}" ${line.quantity === 20 ? 'disabled' : ''}>+</button><button type="button" class="cp-remove" data-cp-remove="${variant.id}">Прибрати</button></div></div></article>`;
}

let activePanel = 'cart';
export function showPanel(type, open = true) {
  activePanel = type;
  const panel = document.querySelector('[data-side-panel]');
  panel.querySelector('#panel-title').textContent = type === 'cart' ? 'Ваш кошик' : 'Збережені моделі';
  const target = panel.querySelector('[data-panel-content]');
  if (type === 'favorites') {
    target.innerHTML = favorites.length ? favorites.map(id => {
      const item = productById(id);
      return `<article class="cp-cart-line"><a href="${productHref(item)}"><img src="${item.image}" alt="${escapeHtml(item.name)}" /></a><div><h3><a href="${productHref(item)}">${escapeHtml(item.name)}</a></h3><p>${escapeHtml(item.size)}</p><strong>від ${money(item.price)}</strong><div class="cp-cart-actions"><a href="${productHref(item)}">Обрати варіант →</a><button type="button" class="cp-remove" data-cp-save="${id}">Прибрати</button></div></div></article>`;
    }).join('') : '<p>Зберігайте моделі сердечком, щоб повернутися до них пізніше.</p><a class="button button-dark" href="/campaign-collection.html">Знайти своє ліжко</a>';
  } else if (!cart.length) {
    target.innerHTML = '<p>Тут будуть меблі для вашої дитячої. Спочатку оберіть модель і комплектацію.</p><a class="button button-dark" href="/campaign-collection.html">До добірки</a>';
  } else {
    const total = cart.reduce((sum, line) => sum + variantById(line.id).price * line.quantity, 0);
    target.innerHTML = cart.map(lineHtml).join('') + `<div class="cp-cart-total"><span>Разом</span><strong>${money(total)}</strong></div><p class="cp-preview-note">Статичний перегляд: вибір зберігається лише у вашому браузері. Замовлення не надсилається, оплата не проводиться.</p><button type="button" class="button button-primary" data-cp-checkout>Перейти до оформлення</button><div data-cp-checkout-root></div>`;
  }
  refreshIcons();
  if (open && !panel.open) openDialog(panel);
}

export function initCampaignState() {
  // Capture acquisition once at entry; internal links never replace a creative ID with a button position.
  try {
    const params = new URLSearchParams(location.search);
    const source = Object.fromEntries([...params].filter(([key]) => /^utm_|^(gclid|fbclid|gbraid|wbraid)$/.test(key)));
    if (Object.keys(source).length) sessionStorage.setItem('bk-campaign-preview-source', JSON.stringify(source));
  } catch { /* No attribution persistence when storage is unavailable. */ }
  updateCounts();
  document.addEventListener('click', event => {
    const target = event.target.closest('button, a');
    if (!target) return;
    if (target.dataset.panel) { event.preventDefault(); showPanel(target.dataset.panel); }
    if (target.dataset.cpSave) {
      const id = target.dataset.cpSave;
      if (!productById(id)) return;
      favorites = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
      save();
      if (document.querySelector('[data-side-panel]').open && activePanel === 'favorites') showPanel('favorites', false);
      else toast(favorites.includes(id) ? 'Модель збережено в обране' : 'Модель прибрано з обраного');
    }
    if (target.dataset.cpQuantity) {
      const line = cart.find(item => item.id === target.dataset.cpQuantity);
      if (line) line.quantity = Math.max(1, Math.min(20, line.quantity + Number(target.dataset.delta)));
      save(); showPanel('cart', false);
    }
    if (target.dataset.cpRemove) { cart = cart.filter(item => item.id !== target.dataset.cpRemove); save(); showPanel('cart', false); }
    if (target.hasAttribute('data-cp-checkout')) {
      previewEvent('begin_checkout');
      document.querySelector('[data-cp-checkout-root]').innerHTML = '<form class="cp-checkout-form" data-cp-checkout-form><label>Ваше ім’я<input type="text" name="name" autocomplete="given-name" required maxlength="80" /></label><label>Телефон<input name="phone" type="tel" autocomplete="tel" required pattern="[+0-9 ()-]{10,20}" placeholder="+380" /></label><button class="button button-dark" type="submit">Переглянути підсумок</button><p role="status" data-cp-checkout-result></p></form>';
      document.querySelector('[data-cp-checkout-form] input').focus();
    }
    if (target.closest('main') && target.tagName === 'A') previewEvent('landing_link_click', { path: target.getAttribute('href') });
  });
  document.addEventListener('submit', event => {
    if (event.target.matches('[data-search-form]')) {
      event.preventDefault();
      const query = new FormData(event.target).get('search');
      location.href = `/campaign-collection.html?q=${encodeURIComponent(query || '')}`;
    }
    if (event.target.matches('[data-cp-checkout-form]')) {
      event.preventDefault();
      const result = event.target.querySelector('[data-cp-checkout-result]');
      result.textContent = 'Ваш вибір готовий до оформлення. У цьому статичному прикладі замовлення не надсилається. Особисті дані не зберігаються.';
      event.target.querySelectorAll('input').forEach(input => { input.value = ''; });
    }
  });
}
