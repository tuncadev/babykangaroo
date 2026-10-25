import { campaignProducts } from '../../data/campaign-catalog.js';
import { escapeHtml, openDialog, refreshIcons, toast } from './ui.js';
import { money, productById, productHref, previewEvent } from './campaign-state.js';

const FAMILY = {
  cars: { label: 'Ліжка-машинки', title: 'Його перша<br /><em>власна машинка.</em>', intro: 'Шість моделей SPACE та ELIT. Два розміри ELIT, більший SPACE і матрац у комплекті — залишилося знайти свою.', image: 'elit-e5', note: 'Матрац уже в комплекті' },
  beds: { label: 'Ліжка з ящиками', title: 'Власний куточок.<br /><em>Для великих снів.</em>', intro: 'Brooklyn з велюровою спинкою чи Kinder Cool із захисним бортиком? Порівняйте моделі й знайдіть своє поєднання.', image: 'brooklyn', note: 'Місце для сну. Місце для речей.' },
  rooms: { label: 'Ліжка-кімнати', title: 'Більше задумів.<br /><em>В одній кімнаті.</em>', intro: 'BED-ROOM №5 із висувним столом: оберіть білий корпус або «Дуб Тахо» та своє поєднання фасадів.', image: 'bedroom-white', note: 'Ліжко та висувний стіл в одній композиції' },
};

export class CampaignCollection {
  constructor(root) {
    this.root = root;
    this.form = root.querySelector('[data-cp-filters]');
    this.cards = [...root.querySelectorAll('[data-cp-card]')];
    this.compared = new Set();
    const params = new URLSearchParams(location.search);
    this.query = (params.get('q') || '').trim().toLowerCase();
    this.form.elements.family.value = FAMILY[params.get('family')] ? params.get('family') : 'cars';
    for (const key of ['budget', 'mechanism', 'sort']) {
      const value = params.get(key);
      if ([...this.form.elements[key].options].some(option => option.value === value)) this.form.elements[key].value = value;
    }
  }
  init() {
    this.form.addEventListener('submit', event => event.preventDefault());
    this.form.addEventListener('change', () => this.render());
    this.root.querySelectorAll('[data-cp-reset]').forEach(button => button.addEventListener('click', () => {
      const family = this.form.elements.family.value;
      this.form.reset(); this.form.elements.family.value = family; this.query = ''; this.render();
    }));
    this.root.addEventListener('change', event => {
      const input = event.target.closest('[data-cp-compare]');
      if (!input) return;
      if (input.checked && this.compared.size >= 3) { input.checked = false; toast('Порівняймо не більше трьох моделей одночасно'); return; }
      input.checked ? this.compared.add(input.dataset.cpCompare) : this.compared.delete(input.dataset.cpCompare);
      this.root.querySelector('[data-cp-compare-bar]').hidden = !this.compared.size;
      this.root.querySelector('[data-cp-compare-count]').textContent = this.compared.size;
    });
    this.root.querySelector('[data-cp-open-compare]').addEventListener('click', () => this.compare());
    this.render();
  }
  render() {
    const state = Object.fromEntries(new FormData(this.form)), family = FAMILY[state.family];
    document.querySelector('[data-cp-family-label]').textContent = family.label;
    document.querySelector('[data-cp-collection-title]').innerHTML = family.title;
    document.querySelector('[data-cp-collection-intro]').textContent = family.intro;
    const image = document.querySelector('[data-cp-collection-image]');
    image.src = productById(family.image).image; image.alt = productById(family.image).name;
    document.querySelector('[data-cp-collection-note]').textContent = family.note;
    this.form.elements.mechanism.disabled = state.family !== 'cars';
    let count = 0;
    for (const card of this.cards) {
      const item = productById(card.dataset.model);
      const variants = item.variants.filter(v => (state.budget === 'all' || v.price <= Number(state.budget)) && (state.family !== 'cars' || state.mechanism === 'all' || (state.mechanism === 'lift' ? !/Без/.test(v.label) && /механізм/.test(v.label) : /Без/.test(v.label))));
      const matchQuery = !this.query || `${item.name} ${item.description} ${item.variants.map(v => v.label).join(' ')}`.toLowerCase().includes(this.query);
      card.hidden = !variants.length || !matchQuery || (this.query ? false : item.family !== state.family);
      if (!card.hidden) count++;
      const cheapest = variants.reduce((best, v) => !best || v.price < best.price ? v : best, null);
      if (cheapest) {
        card.dataset.price = cheapest.price;
        card.querySelector('[data-cp-card-price]').textContent = `від ${money(cheapest.price)}`;
        card.querySelectorAll('[data-cp-product-link]').forEach(link => { link.href = productHref(item, cheapest); });
        card.querySelector('.cp-card__image img').src = cheapest.image;
      }
    }
    const sorted = [...this.cards].sort((a,b) => state.sort === 'price-asc' ? Number(a.dataset.price) - Number(b.dataset.price) : state.sort === 'price-desc' ? Number(b.dataset.price) - Number(a.dataset.price) : this.cards.indexOf(a) - this.cards.indexOf(b));
    sorted.forEach(card => this.root.querySelector('.cp-cards').append(card));
    this.root.querySelector('[data-cp-empty]').hidden = count > 0;
    this.root.querySelector('[data-cp-result-count]').textContent = `Знайдено моделей: ${count}`;
    this.root.querySelector('[data-cp-filter-description]').textContent = this.query ? `Пошук: «${this.query}»` : `${family.label} · ${state.budget === 'all' ? 'будь-який бюджет' : `до ${money(Number(state.budget))}`} · ${state.family === 'cars' ? this.form.elements.mechanism.selectedOptions[0].text : 'усі комплектації'}`;
    const params = new URLSearchParams(location.search);
    for (const [key, value] of Object.entries(state)) params.set(key, value);
    this.query ? params.set('q', this.query) : params.delete('q');
    history.replaceState(null, '', `${location.pathname}?${params}${location.hash}`);
    previewEvent('view_item_list', { family: state.family, count });
  }
  compare() {
    const items = [...this.compared].map(productById);
    const row = (title, render) => `<tr><th scope="row">${title}</th>${items.map(item => `<td>${render(item)}</td>`).join('')}</tr>`;
    document.querySelector('[data-cp-compare-content]').innerHTML = `<div class="cp-comparison"><table><caption class="sr-only">Розміри, комплектація та початкова ціна обраних моделей</caption><thead><tr><th scope="col">Модель</th>${items.map(item => `<th scope="col"><img src="${item.image}" alt="" /><br />${escapeHtml(item.name)}</th>`).join('')}</tr></thead><tbody>${row('Спальне місце', item => escapeHtml(item.size))}${row('Особливість', item => escapeHtml(item.feature))}${row('Початкова ціна', item => `від ${money(item.price)}`)}${row('Комплектації', item => `${item.variants.length} варіантів`)}${row('Ваш вибір', item => `<a href="${productHref(item)}">Обрати варіант →</a>`)}</tbody></table></div><p class="cp-preview-note">Розміри в таблиці — спальні місця, не зовнішні габарити меблів. Початкові ціни стосуються базових варіантів.</p>`;
    openDialog(document.querySelector('[data-cp-compare-dialog]'));
    refreshIcons(); previewEvent('compare_models', { models: items.map(item => item.id) });
  }
}
