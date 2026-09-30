import './styles/tokens.css';
import './styles/shell.css';
import './styles/components.css';
import './styles/pages.css';
import { shell, labels } from './components/shell.js';
import { modal } from './components/modal.js';
import { dashboardPage } from './pages/dashboard.js';
import { productsPage } from './pages/products.js';
import { ordersPage } from './pages/orders.js';
import { inventoryPage } from './pages/inventory.js';
import { customersPage } from './pages/customers.js';
import { shippingPage } from './pages/shipping.js';
import { paymentsPage } from './pages/payments.js';

const app = document.querySelector('#app');
const state = {
  page: 'dashboard', search: '', filter: 'Усі', selectedProduct: null, selectedOrder: null,
  modal: null, payments: { mono: false, liqpay: false }, menuOpen: false,
};

const pages = {
  dashboard: dashboardPage, products: productsPage, orders: ordersPage,
  inventory: inventoryPage, customers: customersPage, shipping: shippingPage,
  payments: paymentsPage,
};
let pendingOrder = null;

function currentPage() {
  const name = window.location.hash.slice(1).split('?')[0];
  return Object.hasOwn(pages, name) ? name : 'dashboard';
}

function render() {
  state.page = currentPage();
  app.innerHTML = shell(state.page, pages[state.page](state)) + modal(state.modal);
  document.body.classList.toggle('menu-open', state.menuOpen);
  document.body.classList.toggle('overlay-open', Boolean(state.modal || state.selectedProduct || state.selectedOrder));
  document.title = `${labels[state.page]} — BabyKangaroo Admin (прототип)`;
}

function toast(message) {
  const element = document.querySelector('#toast');
  if (!element) return;
  element.textContent = message;
  element.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.remove('is-visible'), 4200);
}

function resetPageState() {
  state.search = '';
  state.filter = 'Усі';
  state.selectedProduct = null;
  state.selectedOrder = null;
  state.modal = null;
  state.menuOpen = false;
}

window.addEventListener('hashchange', () => {
  resetPageState();
  state.selectedOrder = pendingOrder;
  pendingOrder = null;
  render();
  window.scrollTo(0, 0);
});

app.addEventListener('input', (event) => {
  if (event.target.id !== 'page-search') return;
  const position = event.target.selectionStart;
  state.search = event.target.value;
  render();
  const replacement = document.querySelector('#page-search');
  replacement?.focus();
  replacement?.setSelectionRange(position, position);
});

app.addEventListener('change', (event) => {
  const payment = event.target.dataset.payment;
  if (!payment) return;
  state.payments[payment] = event.target.checked;
  render();
  toast('Змінено лише вигляд прототипу. Платіжний метод не підключено.');
});

app.addEventListener('submit', (event) => {
  if (event.target.id !== 'demo-form') return;
  event.preventDefault();
  state.modal = null;
  render();
  toast('Форма показує майбутній сценарій. Дані не збережено.');
});

app.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action], [data-filter], [data-product], [data-order]');
  if (!target) return;
  if (target.dataset.filter) {
    state.filter = target.dataset.filter;
    render();
    return;
  }
  if (target.dataset.product) {
    event.preventDefault();
    state.selectedProduct = Number(target.dataset.product);
    state.selectedOrder = null;
    render();
    return;
  }
  if (target.dataset.order) {
    event.preventDefault();
    if (state.page !== 'orders') {
      pendingOrder = target.dataset.order;
      window.location.hash = 'orders';
      return;
    }
    state.selectedOrder = target.dataset.order;
    state.selectedProduct = null;
    render();
    return;
  }
  const action = target.dataset.action;
  if (action === 'menu') state.menuOpen = true;
  else if (action === 'close-menu') state.menuOpen = false;
  else if (action === 'close-detail') { state.selectedProduct = null; state.selectedOrder = null; }
  else if (action === 'close-modal') {
    if (target.classList.contains('modal-overlay') && event.target !== target) return;
    state.modal = null;
  }
  else if (['new-product', 'new-order', 'new-customer', 'stock-adjust'].includes(action)) state.modal = action;
  else {
    toast({ notice: 'Сповіщень поки немає.', 'payment-config': 'Налаштування провайдера з’являться після Go API. Не вводьте справжні ключі в прототип.', 'demo-shipment': 'Створення ТТН буде доступне після підключення Нової пошти.', 'demo-order': 'Обробка замовлень буде доступна після підключення Go API.', 'demo-edit': 'Редагування товару буде доступне після підключення Go API.', 'customer-info': 'Профіль клієнта буде доступний після підключення Go API.', 'filter-info': 'Для прикладу доступні пошук і вкладки статусів.', 'demo-shipping-settings': 'Налаштування доставки з’являться після Go API.' }[action] ?? 'Це статичний прототип. Дані не змінено.');
    return;
  }
  render();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (state.modal || state.selectedProduct || state.selectedOrder || state.menuOpen) {
    state.modal = null;
    state.selectedProduct = null;
    state.selectedOrder = null;
    state.menuOpen = false;
    render();
  }
});

render();
