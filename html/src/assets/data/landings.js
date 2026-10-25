// Ten landing pages for visitors from Instagram (owner request 2026-10-25). Each page is data: hero, sections and a
// product RULE instead of hand-picked products, so the storefront can fill it from the live catalogue later
// (rule types map to WooCommerce queries: newest, category, price range, popularity score, one product + related).
// Every link a page makes carries utm_source=instagram&utm_campaign=<campaign> and the post label in utm_content.
// Presentation fixtures: products come from catalog.js; offer terms marked [демо] are placeholders, not real offers.

const FACTS = {
  payment: { icon: "credit-card", title: "Оплата як зручно", text: "Карткою, Apple Pay чи Google Pay через monopay, під час отримання на Новій пошті або переказом за реквізитами." },
  delivery: { icon: "truck", title: "Доставка Новою поштою", text: "До відділення — безкоштовно. Кур’єр до дверей — за тарифом Нової пошти за вагою." },
  warranty: { icon: "shield-check", title: "Гарантія 12 місяців", text: "На меблі з нашого магазину діє гарантія виробника." },
  inspect: { icon: "package-check", title: "Огляд при отриманні", text: "Оплачуєте накладеним платежем? Спершу оглядаєте меблі у відділенні." },
  returns: { icon: "rotate-ccw", title: "Повернення без клопоту", text: "Зворотну доставку оплачує магазин — деталі на сторінці «Обмін і повернення»." },
  maker: { icon: "heart-handshake", title: "Меблі Viorina Deko", text: "Ми продаємо меблі виробника Viorina Deko — з паспортом пакування й інструкцією зі збирання." },
};

export const landings = [
  {
    slug: "landing-1", file: "landing-1.html", campaign: "ig-new", name: "Новинки з Instagram",
    when: "Пост або Reels про нові моделі; біо-посилання в тиждень запуску колекції.",
    hero: { variant: "post", eyebrow: "НОВЕ В КОЛЕКЦІЇ", title: "Те, що ви щойно бачили в Instagram", lead: "Нові моделі дитячих меблів — уже в каталозі, з цінами та варіантами кольорів.", image: "/images/bed-sofia.webp", cta: "Дивитися новинки" },
    rule: { type: "newest", limit: 8, label: "Найновіші товари каталогу" },
    sections: [{ type: "products", title: "Свіжі надходження", style: "rail" }, { type: "facts", items: ["delivery", "payment", "warranty"] }, { type: "cta", title: "Хочете побачити все?", text: "У каталозі — всі моделі з фільтрами за кольором і ціною.", button: "Відкрити каталог", href: "/catalog-1.html" }],
  },
  {
    slug: "landing-2", file: "landing-2.html", campaign: "ig-reel", name: "Товар із Reels",
    when: "Reels або пост про одну конкретну модель: посилання в сторіс чи біо на час публікації.",
    hero: { variant: "spotlight", eyebrow: "ІЗ НАШОГО REELS", title: "Ліжко Brooklyn", lead: "М’яка спинка, захисний бортик і висувні шухляди — модель з відео, яку найчастіше питають у Direct.", image: "/images/bed-brooklyn.webp", cta: "Обрати колір і розмір" },
    rule: { type: "product", id: "brooklyn", related: 4, label: "Один товар з посту + схожі з тієї ж категорії" },
    sections: [{ type: "spec" }, { type: "facts", items: ["inspect", "delivery", "warranty"] }, { type: "products", title: "Схожі моделі", style: "grid" }],
  },
  {
    slug: "landing-3", file: "landing-3.html", campaign: "ig-newborn", name: "Перше ліжечко",
    when: "Пости для майбутніх батьків: підготовка до народження, вибір першого ліжечка.",
    hero: { variant: "soft", eyebrow: "ДЛЯ НАЙМЕНШИХ", title: "Перше ліжечко без зайвих сумнівів", lead: "Підказали, на що дивитися, і зібрали ліжечка, які зручно поставити поруч із батьківським ліжком.", image: "/images/bed-lavender.jpeg", cta: "Дивитися ліжечка" },
    rule: { type: "category", category: "beds", limit: 6, label: "Категорія «Ліжечка» (за слагом категорії)" },
    sections: [{ type: "checklist", title: "На що звернути увагу", items: ["Висота ложа, яку можна змінювати, коли малюк підростає", "Захисні бортики без гострих кутів", "Розмір матраца — перевірте його перед замовленням", "Місце для зберігання під ліжечком"] }, { type: "products", title: "Ліжечка з каталогу", style: "grid" }, { type: "facts", items: ["inspect", "returns", "warranty"] }],
  },
  {
    slug: "landing-4", file: "landing-4.html", campaign: "ig-room", name: "Кімната під ключ",
    when: "Карусель або Reels з повною кімнатою: ліжко, шафа, стіл в одному стилі.",
    hero: { variant: "full", eyebrow: "КІМНАТА ПІД КЛЮЧ", title: "Уся кімната в одному стилі", lead: "Комплекти, де спальне місце, сходинки й зберігання вже продумані разом.", image: "/images/room-gray.webp", cta: "Дивитися комплекти" },
    rule: { type: "category", category: "rooms", limit: 6, label: "Категорія «Дитячі кімнати» (комплекти)" },
    sections: [{ type: "steps", title: "Як зібрати кімнату", items: [["Оберіть основу", "Ліжко або комплект визначають стиль усієї кімнати."], ["Додайте зберігання", "Шафа, комод і полиці в тому ж кольорі."], ["Доберіть дрібниці", "Матрац, бортики та пуфи — опції на сторінці товару."]] }, { type: "products", title: "Готові комплекти", style: "grid" }, { type: "cta", title: "Потрібна допомога з плануванням?", text: "Напишіть нам розміри кімнати — підкажемо, що вміститься.", button: "Зв’язатися з нами", href: "/contacts.html" }],
  },
  {
    slug: "landing-5", file: "landing-5.html", campaign: "ig-gift", name: "Подарунок дитині",
    when: "Сезон свят і днів народження; пости «що подарувати».",
    hero: { variant: "post", eyebrow: "ІДЕЇ ДЛЯ ПОДАРУНКА", title: "Подарунок, яким користуються щодня", lead: "Меблі, що лишаються з дитиною надовго: від стільчика до власного ліжка. Обирайте за бюджетом.", image: "/images/chair-malyatko.jpeg", cta: "Обрати за бюджетом" },
    rule: { type: "priceTabs", tabs: [["До 8 000 ₴", 0, 8000], ["8 000–12 000 ₴", 8000, 12000], ["Понад 12 000 ₴", 12000, Infinity]], limit: 4, label: "Ціновий діапазон на кожну вкладку" },
    sections: [{ type: "budget" }, { type: "facts", items: ["delivery", "payment", "returns"] }],
  },
  {
    slug: "landing-6", file: "landing-6.html", campaign: "ig-budget", name: "До 8 000 гривень",
    when: "Пости про доступні моделі; таргет на аудиторію, чутливу до ціни.",
    hero: { variant: "price", eyebrow: "ДОСТУПНІ МОДЕЛІ", title: "Гарні меблі до 8 000 ₴", lead: "Добірка моделей до 8 000 гривень. Ціни — у цілих гривнях, як у каталозі.", image: "/images/chair-malyatko.jpeg", cta: "Дивитися добірку", price: "до 8 000 ₴" },
    rule: { type: "price", max: 8000, limit: 8, label: "Ціна до 8 000 ₴, від дешевших" },
    sections: [{ type: "products", title: "До 8 000 ₴", style: "grid" }, { type: "facts", items: ["payment", "delivery", "inspect"] }],
  },
  {
    slug: "landing-7", file: "landing-7.html", campaign: "ig-bestsellers", name: "Хіти продажів",
    when: "Пости «що обирають найчастіше»; ретаргетинг на тих, хто вже бачив профіль.",
    hero: { variant: "split", eyebrow: "ОБИРАЮТЬ НАЙЧАСТІШЕ", title: "Хіти, які батьки додають у кошик", lead: "Рейтинг рахується автоматично: перегляди, кошики й оплачені замовлення за останні тижні.", image: "/images/bed-brooklyn.webp", cta: "Дивитися хіти" },
    rule: { type: "popular", limit: 8, label: "Рейтинг Product Analytics (GET /babykangaroo/v1/popular)" },
    sections: [{ type: "products", title: "Топ за останні 30 днів", style: "ranked" }, { type: "facts", items: ["maker", "warranty", "delivery"] }],
  },
  {
    slug: "landing-8", file: "landing-8.html", campaign: "ig-offer", name: "Сезонна пропозиція",
    when: "Акція або розпродаж (Чорна п’ятниця, новий рік) — сторіс з таймером.",
    hero: { variant: "offer", eyebrow: "ЛИШЕ КІЛЬКА ДНІВ", title: "Сезонна пропозиція [демо]", lead: "[демо] Умови акції, строки й товари задаються під конкретну кампанію; без підтверджених умов ця сторінка не публікується.", image: "/images/room-gray.webp", cta: "Дивитися товари акції", countdown: "до кінця акції [демо]" },
    rule: { type: "category", category: "rooms", limit: 8, label: "Товари зі знижкою (sale price) або позначка акції" },
    sections: [{ type: "products", title: "Товари в акції", style: "grid", badge: "Акція [демо]" }, { type: "facts", items: ["payment", "delivery", "returns"] }],
  },
  {
    slug: "landing-9", file: "landing-9.html", campaign: "ig-first-order", name: "Перше замовлення",
    when: "Таргет на нових підписників: зняти сумніви щодо оплати, доставки й повернення.",
    hero: { variant: "trust", eyebrow: "ВПЕРШЕ У НАС?", title: "Купувати меблі онлайн — спокійно", lead: "Як оплатити, коли приїде і що робити, якщо щось не підійшло. Коротко й чесно.", image: "/images/bed-sofia.webp", cta: "Перейти до каталогу" },
    rule: { type: "popular", limit: 4, label: "4 найпопулярніші товари" },
    sections: [{ type: "facts", items: ["payment", "inspect", "delivery", "returns", "warranty", "maker"], wide: true }, { type: "steps", title: "Як проходить замовлення", items: [["Обираєте", "Колір, розмір і опції на сторінці товару."], ["Оформлюєте", "Контакти й відділення Нової пошти — за хвилину."], ["Отримуєте", "Повідомимо номер ТТН, щойно меблі вирушать."]] }, { type: "products", title: "З чого почати", style: "grid" }],
  },
  {
    slug: "landing-10", file: "landing-10.html", campaign: "ig-age", name: "Меблі за віком",
    when: "Інтерактивні сторіс («скільки років вашій дитині?») з посиланням на відповідь.",
    hero: { variant: "soft", eyebrow: "ПІДБІР ЗА ВІКОМ", title: "Скільки років вашій дитині?", lead: "Оберіть вік — покажемо меблі, які пасують саме зараз і ростуть разом із дитиною.", image: "/images/bed-lavender.jpeg", cta: "Обрати вік" },
    rule: { type: "ageTabs", tabs: [["0–3 роки", ["beds"]], ["3–7 років", ["beds", "chairs"]], ["7+ років", ["rooms"]]], limit: 4, label: "Категорії для кожного віку" },
    sections: [{ type: "age" }, { type: "cta", title: "Не знайшли потрібне?", text: "У каталозі всі моделі з фільтрами.", button: "Відкрити каталог", href: "/catalog-1.html" }],
  },
];

/** The products a rule selects from a catalogue (pure: the live storefront applies the same rule to real data). */
export function selectProducts(rule, products, extra = {}) {
  const items = products.filter((product) => product.price);
  const limit = rule.limit ?? 8;
  switch (rule.type) {
    case "category": return items.filter((product) => (extra.categories ?? [rule.category]).includes(product.category)).slice(0, limit);
    case "price": return items.filter((product) => product.price >= (extra.min ?? rule.min ?? 0) && product.price < (extra.max ?? rule.max ?? Infinity)).sort((a, b) => a.price - b.price).slice(0, limit);
    case "product": return items.filter((product) => product.id !== rule.id && product.category === items.find((item) => item.id === rule.id)?.category).concat(items.filter((product) => product.id !== rule.id)).filter((product, index, list) => list.indexOf(product) === index).slice(0, rule.related ?? 4);
    case "popular": return [...items].sort((a, b) => b.price - a.price).slice(0, limit);  // fixture stand-in for the popularity score
    default: return [...items].reverse().slice(0, limit);  // newest: fixture order reversed stands in for date
  }
}

export function landingFact(key) { return FACTS[key]; }

/** Link that keeps the Instagram campaign and the post label (utm_content) on every click. */
export function landingHref(path, landing, content = "post-label") {
  const params = new URLSearchParams({ utm_source: "instagram", utm_medium: "social", utm_campaign: landing.campaign, utm_content: content });
  return `${path}${path.includes("?") ? "&" : "?"}${params}`;
}
