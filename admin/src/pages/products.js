import { icon, badge, heading, emptyState, escapeHtml } from '../components/ui.js';
import { productIdentity, table, toolbar, infoRow } from '../components/blocks.js';
import { productEditor } from '../components/product-editor.js';

const labels = { published: 'Опубліковано', draft: 'Чернетка', archived: 'Архів' };

function price(minor, currency) {
  return minor === null || minor === undefined
    ? 'Ціну не задано'
    : new Intl.NumberFormat('uk-UA', { style: 'currency', currency }).format(minor / 100);
}

function stock(quantity) {
  if (quantity === null || quantity === undefined) return badge('Невідомо');
  return badge(`${quantity} шт.`, quantity === 0 ? 'danger' : quantity < 5 ? 'warning' : 'success');
}

function productDrawer(selected, state) {
  const detail = state.productDetail?.id === selected.id ? state.productDetail : null;
  return `<div class="drawer-overlay" data-action="close-detail"></div>
    <aside class="detail-drawer" aria-label="Товар ${escapeHtml(selected.name)}">
      <div class="detail-drawer__header"><span class="eyebrow">КАРТКА ТОВАРУ</span><button class="icon-button" data-action="close-detail" aria-label="Закрити">${icon('close')}</button></div>
      ${selected.image ? `<img class="detail-drawer__image" src="${escapeHtml(selected.image)}" alt="${escapeHtml(selected.name)}">` : ''}
      <h2>${escapeHtml(selected.name)}</h2><p class="detail-drawer__sub">${escapeHtml(selected.sku)} · ${escapeHtml(selected.category || 'Без категорії')}</p>
      <div class="detail-drawer__badges">${badge(labels[selected.status] || selected.status, selected.status === 'published' ? 'success' : 'neutral')}${badge(`${selected.variantCount} варіантів`)}</div>
      <div class="info-list">${infoRow('Ціна', `${selected.variantCount > 1 && selected.minPriceMinor !== null ? 'від ' : ''}${price(selected.minPriceMinor, selected.currency)}`)}${infoRow('Тип', selected.type === 'variable' ? 'Варіативний' : 'Простий')}${infoRow('Залишок', selected.stockAvailable === null ? 'Не синхронізовано' : `${selected.stockAvailable} шт.`)}</div>
      <button class="button button--dark button--full" data-action="edit-product" ${state.syncingProducts ? 'disabled' : ''}>${icon('edit', 17)} Редагувати товар</button>
      <h3>Варіанти</h3>
      ${state.detailLoading ? `<p class="product-sync-note">Завантаження варіантів…</p>` : detail ? `<div class="variant-list">${detail.variants.map((variant) => `<div class="variant-list__row"><div><strong>${escapeHtml(variant.options || 'Без параметрів')}</strong><small>${escapeHtml(variant.sku)}</small></div><span>${escapeHtml(price(variant.priceMinor, selected.currency))}</span></div>`).join('')}</div>` : `<p class="product-sync-note">Не вдалося завантажити варіанти.</p>`}
    </aside>`;
}

export function productsPage(state) {
  const products = state.products || [];
  const filtered = products.filter((product) => `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(state.search.toLowerCase()) && (state.filter === 'Усі' || labels[product.status] === state.filter));
  const selected = products.find((product) => product.id === state.selectedProduct);
  const syncLabel = state.syncingProducts ? 'Синхронізація…' : 'Синхронізувати з WooCommerce';
  const action = `<button class="button button--dark" data-action="sync-products" ${state.syncingProducts || state.editingProduct ? 'disabled' : ''}>${icon('arrow', 17)} ${syncLabel}</button>`;
  const tabs = ['Усі', 'Опубліковано', 'Чернетка', 'Архів'];
  let content;
  if (state.productsLoading && !state.productsLoaded) content = emptyState('Завантаження каталогу…');
  else if (state.productsError) content = `<div class="empty-state"><strong>${escapeHtml(state.productsError)}</strong><button class="button button--quiet" data-action="reload-products">Спробувати ще</button></div>`;
  else if (filtered.length) content = table(['Товар', 'Категорія', 'Варіанти', 'Ціна', 'Залишок', 'Статус', ''], filtered.map((product) => `<tr>
    <td><button class="identity-button" data-product="${product.id}">${productIdentity(product)}</button></td>
    <td>${escapeHtml(product.category || 'Без категорії')}</td><td>${product.variantCount}</td>
    <td><strong>${product.variantCount > 1 && product.minPriceMinor !== null ? 'від ' : ''}${escapeHtml(price(product.minPriceMinor, product.currency))}</strong></td>
    <td>${stock(product.stockAvailable)}</td><td>${badge(labels[product.status] || product.status, product.status === 'published' ? 'success' : 'neutral')}</td>
    <td><button class="row-arrow" data-product="${product.id}" aria-label="Переглянути ${escapeHtml(product.name)}">${icon('chevron', 17)}</button></td></tr>`));
  else content = emptyState(state.productsLoaded && products.length === 0 ? 'Каталог порожній. Синхронізуйте товари з WooCommerce.' : 'Нічого не знайдено. Спробуйте інший запит.');
  return `${heading('КАТАЛОГ / ТОВАРИ', 'Товари', 'Товари та ціни з WooCommerce. Оновлення запускається вручну.', action)}
    <div class="tab-row" role="tablist" aria-label="Статус товарів">${tabs.map((tab) => `<button role="tab" aria-selected="${state.filter === tab}" class="tab ${state.filter === tab ? 'is-active' : ''}" data-filter="${tab}">${tab}<span>${tab === 'Усі' ? products.length : products.filter((product) => labels[product.status] === tab).length}</span></button>`).join('')}</div>
    <section class="panel panel--table">${toolbar('Назва, артикул або категорія', state.search)}${content}
      <div class="table-footer">Показано ${filtered.length} із ${products.length} товарів <span>Каталог WooCommerce</span></div></section>
    ${selected ? state.editingProduct ? productEditor(selected, state) : productDrawer(selected, state) : ''}`;
}
