import { productById, productHref, money, previewEvent } from './campaign-state.js';

export function initCampaignRoom() {
  let model = productById('bedroom-white');
  const finish = document.querySelector('[data-cp-room-finish]');
  const image = document.querySelector('[data-cp-room-image]');
  const caption = document.querySelector('[data-cp-room-caption]');
  const planResult = document.querySelector('[data-cp-plan-result]');
  const currentVariant = () => model.variants.find(item => item.id === finish.value) || model.variants[0];
  const update = () => {
    const variant = currentVariant();
    image.src = variant.image;
    caption.textContent = `${model.id === 'bedroom-white' ? 'Білий корпус' : 'Корпус «Дуб Тахо»'} · фасади ${variant.color}`;
    image.alt = `BED-ROOM №5 — ${caption.textContent}`;
    document.querySelector('[data-cp-room-price]').textContent = money(variant.price);
    document.querySelector('[data-cp-room-link]').href = productHref(model, variant);
    document.querySelectorAll('[data-cp-room-base]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cpRoomBase === model.id)));
    planResult.textContent = '';
    previewEvent('select_room_finish', { model: model.id, variant: variant.id });
  };
  document.querySelectorAll('[data-cp-room-base]').forEach(button => button.addEventListener('click', () => {
    const color = currentVariant().color;
    model = productById(button.dataset.cpRoomBase);
    finish.replaceChildren(...model.variants.map(variant => new Option(variant.color, variant.id)));
    finish.value = (model.variants.find(variant => variant.color === color) || model.variants[0]).id;
    update();
  }));
  finish.addEventListener('change', update);
  const form = document.querySelector('[data-cp-room-plan]');
  try {
    const saved = JSON.parse(localStorage.getItem('bk-campaign-room-plan') || 'null');
    if (saved) {
      form.elements.wall.value = saved.wall; form.elements.depth.value = saved.depth;
      const savedModel = productById(saved.model);
      if (savedModel?.family === 'rooms') {
        model = savedModel;
        finish.replaceChildren(...model.variants.map(variant => new Option(variant.color, variant.id)));
        if (model.variants.some(variant => variant.id === saved.variant)) finish.value = saved.variant;
      }
    }
  } catch { /* Measurements are optional. */ }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const plan = { wall: Number(data.get('wall')), depth: Number(data.get('depth')), model: model.id, variant: currentVariant().id };
    let stored = true;
    try { localStorage.setItem('bk-campaign-room-plan', JSON.stringify(plan)); } catch { stored = false; }
    planResult.textContent = `${stored ? 'Збережено в цьому браузері' : 'Ваш план'}: стіна ${plan.wall} см, вільна глибина ${plan.depth} см. ${caption.textContent}. Ці заміри ще не підтверджують, що меблі вмістяться — перевірте зовнішні габарити й проходи.`;
    previewEvent('save_room_plan', { model: model.id });
  });
  update();
}
