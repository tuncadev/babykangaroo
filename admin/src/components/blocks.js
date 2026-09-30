import { icon, escapeHtml, badge, avatar } from './ui.js';

export function statCard({ label, value, meta, iconName, tone = 'blue' }) {
  return `<article class="stat-card"><div class="stat-card__top"><span>${escapeHtml(label)}</span><span class="stat-card__icon stat-card__icon--${tone}">${icon(iconName, 20)}</span></div><strong>${escapeHtml(value)}</strong><small>${escapeHtml(meta)}</small></article>`;
}

export function sectionHeader(title, action = '') {
  return `<div class="section-header"><h2>${escapeHtml(title)}</h2>${action}</div>`;
}

export function productIdentity(product, sub = product.sku) {
  return `<div class="product-identity"><span class="product-thumb">${product.image ? `<img src="${escapeHtml(product.image)}" alt="" loading="lazy">` : icon('box', 18)}</span><span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(sub)}</small></span></div>`;
}

export function customerIdentity(customer) {
  return `<div class="customer-identity">${avatar(customer.initials)}<span><strong>${escapeHtml(customer.name ?? customer.customer)}</strong><small>${escapeHtml(customer.email ?? 'Клієнт магазину')}</small></span></div>`;
}

export function table(headers, rows, className = '') {
  return `<div class="table-scroll"><table class="data-table ${className}"><thead><tr>${headers.map((header) => `<th scope="col">${escapeHtml(header)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export function toolbar(placeholder, value, select = '') {
  return `<div class="table-toolbar"><label class="search-field">${icon('search', 18)}<input id="page-search" type="search" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(value)}" autocomplete="off"></label>${select}</div>`;
}

export function field(label, name, value = '', type = 'text', help = '') {
  return `<label class="form-field"><span>${escapeHtml(label)}</span><input name="${escapeHtml(name)}" type="${type}" value="${escapeHtml(value)}">${help ? `<small>${escapeHtml(help)}</small>` : ''}</label>`;
}

export function infoRow(label, value) {
  return `<div class="info-row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}
