import { campaignProducts } from '../../data/campaign-catalog.js';
import { refreshIcons } from './ui.js';
import { addToCart, money, productById, updateCounts, previewEvent } from './campaign-state.js';
import { campaignFamilies } from '../../data/campaign-families.js';

export function initCampaignProduct(root) {
  const params = new URLSearchParams(location.search);
  const item = productById(params.get('model')) || campaignProducts[0];
  root.replaceChildren(document.querySelector(`#cp-model-${item.id}`).content.cloneNode(true));
  document.title = `${item.name} — BabyKangaroo`;
  document.querySelector('[data-cp-product-name]').textContent = item.name;
  const back = document.querySelector('[data-cp-back-collection]');
  back.href = `/campaign-collection.html?family=${item.family}`;
  back.textContent = campaignFamilies[item.family].label;
  const select = root.querySelector('[data-cp-variant]');
  if (item.variants.some(variant => variant.id === params.get('variant'))) select.value = params.get('variant');
  const image = root.querySelector('[data-cp-main-image]');
  const selectVariant = () => {
    const variant = item.variants.find(v => v.id === select.value) || item.variants[0];
    image.src = variant.image; image.alt = `${item.name} — ${variant.label}`;
    root.querySelector('[data-cp-price]').textContent = money(variant.price);
    root.querySelector('[data-cp-mobile-price]').textContent = money(variant.price);
    root.querySelectorAll('[data-cp-photo]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cpPhoto === variant.image)));
    params.set('model', item.id); params.set('variant', variant.id);
    history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
  };
  select.addEventListener('change', selectVariant);
  selectVariant();
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-cp-photo]');
    if (!button) return;
    image.src = button.dataset.cpPhoto;
    image.alt = `${item.name} — додатковий ракурс або інший колір`;
    root.querySelectorAll('[data-cp-photo]').forEach(el => el.setAttribute('aria-pressed', String(el === button)));
  });
  root.querySelector('[data-cp-buy-form]').addEventListener('submit', event => { event.preventDefault(); addToCart(select.value); });
  const related = campaignProducts.filter(other => other.family === item.family && other.id !== item.id).slice(0, 3);
  const relatedRoot = document.querySelector('[data-cp-related]');
  relatedRoot.replaceChildren(...related.map(other => document.querySelector(`#cp-related-${other.id}`).content.cloneNode(true)));
  refreshIcons(); updateCounts();
  previewEvent('view_item', { model: item.id });
}
