// Demonstration customer-account fixtures for the static design reference.
// Not real customers, orders or tracking numbers. The headless storefront
// replaces these with the signed-in WooCommerce customer and their orders.

// Order statuses map to WooCommerce statuses; "shipped" is a planned custom
// status set when a Nova Poshta waybill (TTN) is attached.
export const orderStatuses = {
  pending: { label: "Очікує оплати", tone: "amber", step: 0 },
  processing: { label: "В обробці", tone: "ice", step: 1 },
  shipped: { label: "В дорозі", tone: "navy", step: 2 },
  completed: { label: "Отримано", tone: "green", step: 3 },
  cancelled: { label: "Скасовано", tone: "muted", step: -1 },
};

// The four "hops" of the order tracker.
export const orderSteps = [
  { label: "Прийнято", icon: "clipboard-check" },
  { label: "Готуємо", icon: "package" },
  { label: "В дорозі", icon: "truck" },
  { label: "Отримано", icon: "house" },
];

export const customer = {
  firstName: "Олена",
  // Ukrainian vocative used in greetings; falls back to firstName when unknown.
  greetingName: "Олено",
  lastName: "Коваль",
  email: "olena.demo@example.com",
  phone: "+380 67 000 00 00",
  memberSince: "березня 2026",
  notifications: { orderSms: true, orderEmail: true, news: false },
};

export const addresses = [
  {
    id: "addr-home",
    label: "Дім",
    method: "branch",
    recipient: "Олена Коваль",
    phone: "+380 67 000 00 00",
    city: "Київ",
    line: "Відділення №52, вул. Велика Васильківська, 100",
    isDefault: true,
  },
  {
    id: "addr-grandma",
    label: "Бабуся",
    method: "courier",
    recipient: "Ганна Коваль",
    phone: "+380 50 000 00 00",
    city: "Львів",
    line: "вул. Зелена, 12, кв. 4",
    isDefault: false,
  },
];

export const orders = [
  {
    number: "BK-10482",
    date: "12 жовтня 2026",
    status: "shipped",
    items: [
      { productId: "brooklyn", name: "Ліжко Brooklyn", image: "/images/bed-brooklyn.webp", option: "160×80 · Рожевий / білий · + матрац", quantity: 1, price: 12490 },
      { productId: "malyatko", name: "Крісло «Малятко»", image: "/images/chair-malyatko.jpeg", option: "Сірий", quantity: 1, price: 7300 },
    ],
    delivery: { method: "Відділення Нової пошти", city: "Київ", line: "Відділення №52", ttn: "20450000000000", eta: "16–17 жовтня" },
    payment: { method: "Картка онлайн · monopay", status: "Оплачено" },
    shipping: 0,
    total: 19790,
  },
  {
    number: "BK-10417",
    date: "28 вересня 2026",
    status: "completed",
    items: [
      { productId: "bedroom", name: "Кімната BED-ROOM №5", image: "/images/room-gray.webp", option: "Сірий / білий", quantity: 1, price: 14783 },
    ],
    delivery: { method: "Кур’єр Нової пошти", city: "Львів", line: "вул. Зелена, 12, кв. 4", ttn: "20450000000001", eta: "Отримано 2 жовтня" },
    payment: { method: "Оплата частинами · Hutko", status: "Оплачено" },
    shipping: 0,
    total: 14783,
  },
  {
    number: "BK-10388",
    date: "9 вересня 2026",
    status: "completed",
    items: [
      { productId: "sofia", name: "Ліжко Sofia", image: "/images/bed-sofia.webp", option: "Рожевий / білий · + LED-підсвітка", quantity: 1, price: 9165 },
    ],
    delivery: { method: "Відділення Нової пошти", city: "Київ", line: "Відділення №52", ttn: "20450000000002", eta: "Отримано 13 вересня" },
    payment: { method: "Банківський переказ", status: "Оплачено" },
    shipping: 0,
    total: 9165,
  },
  {
    number: "BK-10301",
    date: "17 серпня 2026",
    status: "cancelled",
    items: [
      { productId: "malyatko", name: "Крісло «Малятко»", image: "/images/chair-malyatko.jpeg", option: "Рожевий", quantity: 2, price: 7300 },
    ],
    delivery: { method: "Відділення Нової пошти", city: "Київ", line: "Відділення №52", ttn: "", eta: "" },
    payment: { method: "Банківський переказ", status: "Не оплачено" },
    shipping: 0,
    total: 14600,
  },
];

export const accountNav = [
  { id: "overview", label: "Огляд", icon: "layout-dashboard", href: "/account.html" },
  { id: "orders", label: "Замовлення", icon: "package", href: "/account-orders.html", count: orders.length },
  { id: "wishlist", label: "Обране", icon: "heart", href: "/account-wishlist.html", countKey: "favorites" },
  { id: "addresses", label: "Адреси", icon: "map-pin", href: "/account-addresses.html", count: addresses.length },
  { id: "profile", label: "Профіль", icon: "user-round-cog", href: "/account-profile.html" },
];

export const account = { customer, addresses, orders, orderStatuses, orderSteps, accountNav };
