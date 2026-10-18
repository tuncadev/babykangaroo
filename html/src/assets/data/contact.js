// Contact page fixture for the five «Зв'яжіться з нами» examples (contact-1…5.html, 2026-10-18).
// Every example uses the same reasons, fields and texts; only the presentation differs.
// The storefront will read phone, e-mail and hours from WordPress → «Дані магазину»; the values below
// are the ones in docs/legal/07-seller-contacts.md and the current contacts page.
// Field names are the payload keys the later WordPress handler (babykangaroo-mail) will receive.

export const shopContacts = {
  phone: "+380 93 608 95 92",
  phoneHref: "tel:+380936089592",
  email: "info@babykangaroo.com.ua",
  hours: "Пн–Пт, 09:00–18:00",
  hoursNote: "Повідомлення у вихідні побачимо й відповімо в найближчий робочий день.",
};

const ORDER_NUMBER = {
  name: "order_number",
  label: "Номер замовлення",
  type: "text",
  required: true,
  inputmode: "numeric",
  pattern: "^\\d{3,10}$",
  placeholder: "Напр. 1048",
  hint: "Є в листі-підтвердженні та в кабінеті → «Замовлення».",
  errorRequired: "Вкажіть номер замовлення.",
  errorPattern: "Номер замовлення — від 3 до 10 цифр.",
};

const IMAGES = "image/jpeg,image/png,image/webp,image/heic";

/**
 * Field types: text, date, select, textarea, radio (one choice), chips (several choices).
 * attachments.max 0 hides the upload; required true asks for at least one file.
 */
export const contactReasons = [
  {
    id: "product",
    label: "Питання про товар",
    short: "Розміри, кольори, комплектація",
    icon: "armchair",
    hint: "Напишіть, яка модель вас цікавить і для якої кімнати. Так ми швидше підкажемо розміри й комплектацію.",
    prepare: ["Назва моделі або посилання", "Розміри кімнати чи ніші", "Вік дитини, якщо обираєте ліжко"],
    faq: [
      { q: "Чи можна змінити колір фасадів?", a: "Кольори залежать від колекції Viorina Deko. Вкажіть модель — ми перевіримо доступні варіанти." },
      { q: "Чи входить матрац у комплект?", a: "Комплектація вказана на сторінці товару в розділі «Комплектація». Якщо матраца там немає, його можна додати окремо." },
      { q: "Чи потрібне збирання?", a: "Меблі доставляються в упаковці виробника з інструкцією. Збирання не входить у вартість." },
    ],
    fields: [
      { name: "product", label: "Модель або посилання на товар", type: "text", required: true, placeholder: "Напр. ліжко-машинка Elit", errorRequired: "Вкажіть модель або вставте посилання." },
      { name: "topics", label: "Що цікавить", type: "chips", options: ["Розміри", "Кольори та матеріали", "Комплектація", "Терміни виготовлення", "Ціна"] },
      { name: "room_size", label: "Розміри кімнати (необовʼязково)", type: "text", placeholder: "Напр. 3 × 3,5 м", hint: "Допоможе порадити модель, яка поміститься." },
    ],
    message: { label: "Ваше питання", placeholder: "Напр. чи поміститься ліжко в нішу 170 см?" },
    attachments: { max: 3, accept: IMAGES, maxMb: 10, label: "Фото кімнати або ескіз", hint: "До 3 фото: JPG, PNG, WEBP або HEIC, до 10 МБ кожне." },
  },
  {
    id: "order",
    label: "Статус замовлення",
    short: "Відправлення, зміни, оплата",
    icon: "package",
    hint: "Номер замовлення допоможе знайти його без зайвих запитань. Контакти вкажіть ті, що були в замовленні.",
    prepare: ["Номер замовлення", "Телефон або e-mail із замовлення"],
    faq: [
      { q: "Коли відправлять моє замовлення?", a: "Строк відправлення вказаний у листі-підтвердженні. Статус також видно в кабінеті → «Замовлення»." },
      { q: "Чи можна змінити адресу доставки?", a: "Так, поки замовлення не передане перевізнику. Оберіть «Змінити замовлення» і вкажіть нову адресу." },
    ],
    fields: [
      ORDER_NUMBER,
      {
        name: "order_topic",
        label: "Що потрібно",
        type: "radio",
        required: true,
        options: ["Дізнатися статус", "Змінити замовлення", "Скасувати замовлення", "Питання щодо оплати"],
        errorRequired: "Оберіть, що потрібно зробити із замовленням.",
      },
    ],
    message: { label: "Деталі (необовʼязково)", placeholder: "Напр. нова адреса доставки або що змінити", optional: true },
    attachments: { max: 0 },
  },
  {
    id: "delivery",
    label: "Доставка Новою поштою",
    short: "Посилка, відділення, кур’єр",
    icon: "truck",
    hint: "Якщо посилку вже відправлено, номер ТТН є в SMS від Нової пошти та в кабінеті.",
    prepare: ["Номер ТТН (14 цифр), якщо є", "Місто та відділення", "Фото упаковки, якщо вона пошкоджена"],
    faq: [
      { q: "Посилка пошкоджена — що робити?", a: "Огляньте упаковку у відділенні, складіть акт із працівником Нової пошти й надішліть нам фото." },
      { q: "Скільки коштує доставка у відділення?", a: "Доставка у відділення — безкоштовна. Кур’єрська доставка оплачується за тарифом Нової пошти." },
    ],
    fields: [
      { name: "ttn", label: "Номер ТТН (необовʼязково)", type: "text", inputmode: "numeric", pattern: "^\\d{14}$", placeholder: "20 4500 0000 0000", hint: "14 цифр із SMS Нової пошти.", errorPattern: "Номер ТТН має 14 цифр." },
      { name: "city", label: "Місто доставки", type: "text", required: true, autocomplete: "address-level2", placeholder: "Напр. Львів", errorRequired: "Вкажіть місто доставки." },
      {
        name: "delivery_topic",
        label: "Що сталося",
        type: "select",
        required: true,
        options: ["Де моя посилка?", "Змінити відділення або адресу", "Пошкоджена упаковка", "Кур’єрська доставка", "Інше"],
        errorRequired: "Оберіть, що сталося з доставкою.",
      },
    ],
    message: { label: "Опишіть ситуацію", placeholder: "Напр. відділення не приймає габаритні посилки" },
    attachments: { max: 3, accept: IMAGES, maxMb: 10, label: "Фото упаковки або акта", hint: "До 3 фото, до 10 МБ кожне." },
  },
  {
    id: "return",
    label: "Повернення або гарантія",
    short: "Обмін, повернення, недолік",
    icon: "shield-check",
    hint: "Для гарантійного випадку потрібні фото: загальний вигляд, недолік зблизька та етикетка з маркуванням.",
    prepare: ["Номер замовлення", "Дата отримання", "2–3 фото недоліку та етикетки"],
    links: [
      { href: "/returns-exchanges.html", label: "Обмін та повернення" },
      { href: "/warranty.html", label: "Гарантія" },
    ],
    faq: [
      { q: "Хто оплачує зворотну доставку?", a: "Зворотну доставку оплачує магазин. Умови — у документі «Обмін та повернення»." },
      { q: "Які меблі не можна повернути?", a: "Конфігурації, виготовлені на замовлення поза каталогом. Решту умов описано в документі «Обмін та повернення»." },
    ],
    fields: [
      {
        name: "claim_type",
        label: "Тип звернення",
        type: "radio",
        required: true,
        options: ["Повернення", "Обмін", "Гарантійний випадок"],
        errorRequired: "Оберіть тип звернення.",
      },
      ORDER_NUMBER,
      { name: "product", label: "Товар", type: "text", required: true, placeholder: "Напр. комод Teenager", errorRequired: "Вкажіть, якого товару стосується звернення." },
      { name: "received_at", label: "Дата отримання", type: "date", required: true, max: "today", errorRequired: "Вкажіть дату отримання.", errorMax: "Дата не може бути в майбутньому." },
    ],
    message: { label: "Опишіть проблему", placeholder: "Що саме не так і коли ви це помітили" },
    attachments: { max: 5, min: 1, accept: IMAGES, maxMb: 10, label: "Фото недоліку", hint: "Обовʼязково: від 1 до 5 фото, до 10 МБ кожне." },
  },
  {
    id: "wholesale",
    label: "Співпраця та опт",
    short: "Дизайнерам, закладам, магазинам",
    icon: "building-2",
    hint: "Розкажіть про проєкт і орієнтовний обсяг. Для комерційної пропозиції потрібен e-mail.",
    prepare: ["Назва компанії", "Тип проєкту та обсяг", "Специфікація або план, якщо є"],
    faq: [
      { q: "Чи працюєте з дизайнерами інтерʼєру?", a: "Так. Опишіть проєкт, і ми підготуємо пропозицію для вашого замовлення." },
    ],
    requireEmail: true,
    fields: [
      { name: "company", label: "Компанія або студія", type: "text", required: true, autocomplete: "organization", errorRequired: "Вкажіть назву компанії або студії." },
      { name: "edrpou", label: "Код ЄДРПОУ (необовʼязково)", type: "text", inputmode: "numeric", pattern: "^\\d{8}$", errorPattern: "Код ЄДРПОУ має 8 цифр." },
      {
        name: "partner_type",
        label: "Хто ви",
        type: "select",
        required: true,
        options: ["Дизайнер інтерʼєру", "Меблевий магазин", "Дитячий садок або заклад", "Готель або забудовник", "Інше"],
        errorRequired: "Оберіть, хто ви.",
      },
      { name: "volume", label: "Орієнтовний обсяг (необовʼязково)", type: "text", placeholder: "Напр. 12 ліжок, 4 шафи" },
    ],
    message: { label: "Про проєкт", placeholder: "Місто, терміни, які меблі потрібні" },
    attachments: { max: 3, accept: `${IMAGES},application/pdf,.doc,.docx,.xls,.xlsx`, maxMb: 20, label: "Специфікація або план", hint: "PDF, Word, Excel або фото, до 20 МБ кожен." },
  },
  {
    id: "other",
    label: "Інше питання",
    short: "Пропозиції, відгуки, все інше",
    icon: "circle-help",
    hint: "Напишіть як є — ми прочитаємо й відповімо або передамо колегам.",
    prepare: ["Кілька речень про ваше питання"],
    faq: [],
    fields: [{ name: "subject", label: "Тема (необовʼязково)", type: "text", placeholder: "Коротко про що" }],
    message: { label: "Повідомлення", placeholder: "Ваше питання чи пропозиція" },
    attachments: { max: 2, accept: `${IMAGES},application/pdf`, maxMb: 10, label: "Файл (необовʼязково)", hint: "До 2 файлів: фото або PDF, до 10 МБ." },
  },
];

export const contactChannels = ["Дзвінок", "SMS або месенджер", "E-mail"];

export const contactVariants = [
  { id: 1, file: "contact-1.html", name: "Плитки", idea: "Тема — плитки з іконками над однією формою; праворуч контакти й «Що підготувати» для обраної теми." },
  { id: 2, file: "contact-2.html", name: "Майстер", idea: "Чотири кроки з прогресом: тема → деталі → контакти → перевірка. Помилки показуються на кожному кроці." },
  { id: 3, file: "contact-3.html", name: "Розмова", idea: "Форма як переписка: тему обирають кнопками-відповідями, наступні питання з’являються по черзі." },
  { id: 4, file: "contact-4.html", name: "Центр підтримки", idea: "Вкладки тем ліворуч, форма в центрі, праворуч підказки й відповіді саме для цієї теми." },
  { id: 5, file: "contact-5.html", name: "Спершу відповідь", idea: "Спочатку короткі відповіді на часті питання теми; форма відкривається, якщо відповіді не вистачило." },
];
