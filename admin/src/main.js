import './styles/tokens.css';
import './styles/shell.css';
import './styles/components.css';
import './styles/pages.css';
import './styles/product-editor.css';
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
  products: [], productsLoading: false, productsError: '', productsLoaded: false,
  productDetail: null, detailLoading: false, syncingProducts: false,
  editingProduct: false, productEditor: null, productSaving: false,
  editorLoading: false, editorError: '', editorConflict: false, editorSourceSaved: false,
};

const pages = {
  dashboard: dashboardPage, products: productsPage, orders: ordersPage,
  inventory: inventoryPage, customers: customersPage, shipping: shippingPage,
  payments: paymentsPage,
};
let pendingOrder = null;
let editorRequest = 0;

function currentPage() {
  const name = window.location.hash.slice(1).split('?')[0];
  return Object.hasOwn(pages, name) ? name : 'dashboard';
}

function render() {
  state.page = currentPage();
  app.innerHTML = shell(state.page, pages[state.page](state)) + modal(state.modal);
  document.body.classList.toggle('menu-open', state.menuOpen);
  document.body.classList.toggle('overlay-open', Boolean(state.modal || state.selectedProduct || state.selectedOrder));
  document.title = `${labels[state.page]} — BabyKangaroo Admin${state.page === 'products' ? '' : ' (прототип)'}`;
}

async function api(path, options) {
  const response = await fetch(path, { ...options, headers: { Accept: 'application/json', ...options?.headers } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `API: HTTP ${response.status}`);
    error.code = data.code;
    error.sourceSaved = data.sourceSaved;
    throw error;
  }
  return data;
}

async function loadProducts() {
  state.productsLoading = true;
  state.productsError = '';
  render();
  try {
    state.products = await api('/api/products');
    state.productsLoaded = true;
  } catch (error) {
    state.productsError = error.message;
  } finally {
    state.productsLoading = false;
    render();
  }
}

async function loadProductDetail(id) {
  state.productDetail = null;
  state.detailLoading = true;
  render();
  try {
    const detail = await api(`/api/products/${id}`);
    if (state.selectedProduct === id) state.productDetail = detail;
  } catch (error) {
    toast(error.message);
  } finally {
    state.detailLoading = false;
    render();
  }
}

async function syncProducts() {
  state.syncingProducts = true;
  render();
  try {
    const result = await api('/api/sync/products', { method: 'POST' });
    toast(`Синхронізовано ${result.products} товарів і ${result.variants} варіантів.`);
    await loadProducts();
  } catch (error) {
    toast(error.message);
  } finally {
    state.syncingProducts = false;
    render();
  }
}

function resetProductEditor() {
  editorRequest += 1;
  state.editingProduct = false;
  state.productEditor = null;
  state.editorLoading = false;
  state.editorError = '';
  state.editorConflict = false;
  state.editorSourceSaved = false;
}

function editorDirty() {
  return state.productEditor && !state.editorSourceSaved &&
    JSON.stringify(state.productEditor.fields) !== JSON.stringify(state.productEditor.original);
}

function canLeaveEditor() {
  if (state.productSaving) return false;
  return !editorDirty() || window.confirm('Відкинути незбережені зміни товару?');
}

async function loadProductEditor() {
  const id = state.selectedProduct;
  const request = ++editorRequest;
  state.editingProduct = true;
  state.productEditor = null;
  state.editorLoading = true;
  state.editorError = '';
  state.editorConflict = false;
  state.editorSourceSaved = false;
  render();
  try {
    const editor = await api(`/api/products/${id}/edit`);
    if (request !== editorRequest || state.selectedProduct !== id) return;
    editor.original = structuredClone(editor.fields);
    state.productEditor = editor;
  } catch (error) {
    if (request === editorRequest) state.editorError = error.message;
  } finally {
    if (request === editorRequest) {
      state.editorLoading = false;
      render();
      document.querySelector('[data-edit-field="name"]')?.focus();
    }
  }
}

async function saveProduct() {
  if (!state.productEditor || state.productSaving || state.editorSourceSaved) return;
  const id = state.selectedProduct;
  const editor = state.productEditor;
  state.productSaving = true;
  state.editorError = '';
  state.editorConflict = false;
  render();
  let saved = false;
  try {
    const detail = await api(`/api/products/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...editor.fields, version: editor.version }),
    });
    const { variants, ...row } = detail;
    state.products = state.products.map((product) => product.id === id ? row : product)
      .sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    if (state.selectedProduct === id) state.productDetail = detail;
    resetProductEditor();
    saved = true;
  } catch (error) {
    if (state.productEditor === editor) {
      state.editorError = error.message;
      state.editorConflict = error.code === 'product_changed';
      state.editorSourceSaved = Boolean(error.sourceSaved);
    }
  } finally {
    state.productSaving = false;
    render();
    if (saved) toast('Зміни товару збережено у WooCommerce.');
  }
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
  resetProductEditor();
  state.search = '';
  state.filter = 'Усі';
  state.selectedProduct = null;
  state.productDetail = null;
  state.selectedOrder = null;
  state.modal = null;
  state.menuOpen = false;
}

window.addEventListener('hashchange', () => {
  resetPageState();
  state.selectedOrder = pendingOrder;
  pendingOrder = null;
  render();
  if (state.page === 'products' && !state.productsLoaded) loadProducts();
  window.scrollTo(0, 0);
});

app.addEventListener('input', (event) => {
  const editField = event.target.dataset.editField;
  if (editField && state.productEditor) {
    state.productEditor.fields[editField] = event.target.value;
    return;
  }
  if (event.target.id !== 'page-search') return;
  const position = event.target.selectionStart;
  state.search = event.target.value;
  render();
  const replacement = document.querySelector('#page-search');
  replacement?.focus();
  replacement?.setSelectionRange(position, position);
});

app.addEventListener('change', (event) => {
  if (event.target.dataset.editField && state.productEditor) {
    state.productEditor.fields[event.target.dataset.editField] = event.target.value;
    return;
  }
  if (event.target.dataset.editCategory && state.productEditor) {
    const id = Number(event.target.dataset.editCategory);
    const ids = new Set(state.productEditor.fields.categoryIds);
    if (event.target.checked) ids.add(id); else ids.delete(id);
    state.productEditor.fields.categoryIds = [...ids].sort((a, b) => a - b);
    return;
  }
  const payment = event.target.dataset.payment;
  if (!payment) return;
  state.payments[payment] = event.target.checked;
  render();
  toast('Змінено лише вигляд прототипу. Платіжний метод не підключено.');
});

app.addEventListener('submit', (event) => {
  if (event.target.id === 'product-edit-form') {
    event.preventDefault();
    saveProduct();
    return;
  }
  if (event.target.id !== 'demo-form') return;
  event.preventDefault();
  state.modal = null;
  render();
  toast('Форма показує майбутній сценарій. Дані не збережено.');
});

app.addEventListener('click', (event) => {
  if (event.target.closest('a[href^="#"]') && !canLeaveEditor()) {
    event.preventDefault();
    return;
  }
  const target = event.target.closest('[data-action], [data-filter], [data-product], [data-order]');
  if (!target) return;
  if (target.disabled) return;
  if (target.dataset.filter) {
    state.filter = target.dataset.filter;
    render();
    return;
  }
  if (target.dataset.product) {
    event.preventDefault();
    if (!canLeaveEditor()) return;
    resetProductEditor();
    state.selectedProduct = Number(target.dataset.product);
    state.selectedOrder = null;
    loadProductDetail(state.selectedProduct);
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
  else if (action === 'sync-products') { if (!state.syncingProducts && !state.editingProduct) syncProducts(); return; }
  else if (action === 'edit-product' || action === 'reload-product-editor') { loadProductEditor(); return; }
  else if (action === 'cancel-product-edit') { if (!canLeaveEditor()) return; resetProductEditor(); }
  else if (action === 'reload-products') { loadProducts(); return; }
  else if (action === 'close-menu') state.menuOpen = false;
  else if (action === 'close-detail') { if (!canLeaveEditor()) return; resetProductEditor(); state.selectedProduct = null; state.productDetail = null; state.selectedOrder = null; }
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
  if (!canLeaveEditor()) return;
  if (state.modal || state.selectedProduct || state.selectedOrder || state.menuOpen) {
    resetProductEditor();
    state.modal = null;
    state.selectedProduct = null;
    state.productDetail = null;
    state.selectedOrder = null;
    state.menuOpen = false;
    render();
  }
});

window.addEventListener('beforeunload', (event) => {
  if (editorDirty() || state.productSaving) {
    event.preventDefault();
    event.returnValue = '';
  }
});

render();
if (state.page === 'products') loadProducts();
