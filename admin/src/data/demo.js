// Presentation fixtures only. Never use these numbers for prices, availability or fulfilment.
export const products = [
  { id: 1, sku: 'VD-1042', name: 'Ліжко Brooklyn', category: 'Ліжка', image: '/images/bed-brooklyn.webp', variants: 24, price: 'від 13 900 ₴', stock: 8, status: 'Опубліковано', related: ['Ліжко Sofia', 'Крісло Малятко'] },
  { id: 2, sku: 'VD-2078', name: 'Ліжко Sofia', category: 'Ліжка', image: '/images/bed-sofia.webp', variants: 12, price: 'від 12 500 ₴', stock: 3, status: 'Опубліковано', related: ['Ліжко Brooklyn'] },
  { id: 3, sku: 'VD-3184', name: 'Крісло Малятко', category: 'Крісла', image: '/images/chair-malyatko.jpeg', variants: 4, price: '4 200 ₴', stock: 0, status: 'Чернетка', related: ['Ліжко Sofia'] },
  { id: 4, sku: 'VD-4265', name: 'Ліжко Lavender', category: 'Ліжка', image: '/images/bed-lavender.jpeg', variants: 16, price: 'від 15 800 ₴', stock: 11, status: 'Опубліковано', related: ['Ліжко Brooklyn'] },
];

export const orders = [
  { id: 'BK-1048', customer: 'Олена Мельник', initials: 'ОМ', date: 'Сьогодні, 10:42', items: 'Ліжко Brooklyn · 1 шт.', total: '13 900 ₴', payment: 'Оплачено', fulfillment: 'До комплектації', shipping: 'Нова пошта · відділення', tracking: 'Очікує створення ТТН', method: 'monobank' },
  { id: 'BK-1047', customer: 'Андрій Коваль', initials: 'АК', date: 'Сьогодні, 09:16', items: 'Ліжко Sofia · 1 шт.', total: '12 500 ₴', payment: 'Очікує оплати', fulfillment: 'Новий', shipping: 'Нова пошта · поштомат', tracking: 'Очікує оплати', method: 'LiqPay' },
  { id: 'BK-1046', customer: 'Марія Бондар', initials: 'МБ', date: 'Вчора, 16:20', items: 'Ліжко Lavender · 1 шт.', total: '15 800 ₴', payment: 'Оплачено', fulfillment: 'Передано перевізнику', shipping: 'Нова пошта · відділення', tracking: '20450732145012', method: 'monobank' },
  { id: 'BK-1045', customer: 'Ірина Савчук', initials: 'ІС', date: 'Вчора, 11:05', items: 'Крісло Малятко · 1 шт.', total: '4 200 ₴', payment: 'Повернення', fulfillment: 'Скасовано', shipping: 'Нова пошта · адресна', tracking: 'Не створено', method: 'LiqPay' },
];

export const customers = [
  { name: 'Олена Мельник', initials: 'ОМ', email: 'olena.m@example.com', phone: '+380 67 *** ** 41', orders: 3, spent: '36 200 ₴', joined: '12 вер 2026', type: 'Постійний' },
  { name: 'Андрій Коваль', initials: 'АК', email: 'andrii.k@example.com', phone: '+380 50 *** ** 82', orders: 1, spent: '12 500 ₴', joined: '29 вер 2026', type: 'Новий' },
  { name: 'Марія Бондар', initials: 'МБ', email: 'mariia.b@example.com', phone: '+380 93 *** ** 17', orders: 2, spent: '27 600 ₴', joined: '08 сер 2026', type: 'Постійний' },
  { name: 'Ірина Савчук', initials: 'ІС', email: 'iryna.s@example.com', phone: '+380 66 *** ** 94', orders: 1, spent: '4 200 ₴', joined: '16 вер 2026', type: 'Новий' },
];

export const stockRows = [
  { sku: 'VD-1042-01', product: 'Ліжко Brooklyn', variant: 'Білий · 80 × 160', available: 2, reserved: 1, threshold: 4, image: '/images/bed-brooklyn.webp' },
  { sku: 'VD-1042-02', product: 'Ліжко Brooklyn', variant: 'Дуб Тахо · 80 × 160', available: 6, reserved: 0, threshold: 4, image: '/images/bed-brooklyn.webp' },
  { sku: 'VD-2078-01', product: 'Ліжко Sofia', variant: 'Білий · 80 × 160', available: 3, reserved: 1, threshold: 4, image: '/images/bed-sofia.webp' },
  { sku: 'VD-3184-01', product: 'Крісло Малятко', variant: 'Бежевий', available: 0, reserved: 0, threshold: 2, image: '/images/chair-malyatko.jpeg' },
  { sku: 'VD-4265-01', product: 'Ліжко Lavender', variant: 'Лаванда · 90 × 200', available: 11, reserved: 0, threshold: 4, image: '/images/bed-lavender.jpeg' },
];
