// Catalogue menu fixture for the menu examples (menu-1…5.html): the real WooCommerce category tree
// (names, slugs, product counts) as on the local site, 17.10.2026. Empty categories are left out, as on the storefront.
// Images (each category and subcategory has its own) are demonstration photos from public/images; the storefront will use the category thumbnails.
const category = (name, slug, count, children = [], image = null) => ({ name, slug, count, href: `/catalog-1.html?category=${slug}`, children, image });
const BED = "/images/bed-brooklyn.webp", SOFIA = "/images/bed-sofia.webp", ROOM = "/images/room-gray.webp", LAVENDER = "/images/bed-lavender.jpeg", CHAIR = "/images/chair-malyatko.jpeg";

export const menuCategories = [
  {
    ...category("Ліжка", "lizhka", 34, [
      category("Дитячі ліжка", "dytiachi-lizhka", 9, [category("BED-ROOM", "lizhko-bed-room", 1)], SOFIA),
      category("Ліжка-машинки", "lizhka-mashynky", 11, [
        category("Elit", "lizhka-mashynky-elit", 4),
        category("Premium", "lizhka-mashynky-premium", 5),
        category("Space", "lizhka-mashynky-space", 2),
      ], BED),
      category("Ліжка-кімнати", "lizhka-kimnaty", 3, [], ROOM),
    ]),
    image: "/images/bed-brooklyn.webp",
    note: "Від немовлят до підлітків",
  },
  {
    ...category("Зберігання", "zberihannia", 12, [
      category("Шафи", "shafy", 3, [category("Drive", "shafy-drive", 1), category("Teenager", "shafy-teenager", 2)], ROOM),
      category("Комоди", "komody", 3, [category("Drive", "komody-drive", 1), category("Teenager", "komody-teenager", 2)], LAVENDER),
      category("Приліжкові тумби", "prylizhkovi-tumby", 2, [], SOFIA),
      category("Стелажі", "stelazhi", 2, [category("Drive", "stelazhi-drive", 2)], BED),
      category("Пенали", "penaly", 1, [category("Drive", "penaly-drive", 1)], CHAIR),
      category("Настінні полиці", "nastinni-polytsi", 1, [category("Drive", "nastinni-polytsi-drive", 1)], ROOM),
    ]),
    image: "/images/room-gray.webp",
    note: "Шафи, комоди, стелажі",
  },
  {
    ...category("Столи", "stoly", 6, [
      category("Письмові столи", "pysmovi-stoly", 5, [category("Teenager", "pysmovi-stoly-teenager", 2), category("BED-ROOM", "stil-bed-room", 1)], SOFIA),
      category("Кутові столи", "kutovi-stoly", 1, [category("Teenager", "kutovi-stoly-teenager", 1)], ROOM),
    ]),
    image: "/images/bed-sofia.webp",
    note: "Для навчання й творчості",
  },
  {
    ...category("Крісла та пуфи", "krisla-ta-pufy", 11, [category("Крісла", "krisla", 6, [], CHAIR), category("Пуфи", "pufy", 5, [], LAVENDER)]),
    image: "/images/chair-malyatko.jpeg",
    note: "М’які й безпечні",
  },
  { ...category("Матраци", "matratsy", 3), image: "/images/bed-lavender.jpeg", note: "Для здорового сну" },
  {
    ...category("Текстиль для сну", "tekstyl-dlia-snu", 2, [category("Наматрацники", "namatratsnyky", 1, [], LAVENDER), category("Простирадла", "prostyradla", 1, [], SOFIA)]),
    image: "/images/bed-lavender.jpeg",
    note: "Наматрацники й простирадла",
  },
];

/** The five examples, for the switcher bar. */
export const menuVariants = [
  { id: 1, file: "menu-1.html", name: "Компактний список", idea: "Вузький список під пунктом меню" },
  { id: 2, file: "menu-2.html", name: "Дві колонки", idea: "Підкатегорії зліва, серії й фото справа" },
  { id: 3, file: "menu-3.html", name: "Підрядок", idea: "Тонкий рядок під меню, без перекриття сторінки" },
  { id: 4, file: "menu-4.html", name: "Плитки з фото", idea: "Низька смуга з круглими фото" },
  { id: 5, file: "menu-5.html", name: "Панель каталогу", idea: "Одна кнопка «Каталог» відкриває бокову панель" },
];

const productPlural = new Intl.PluralRules("uk");
export function products(count) {
  const word = { one: "товар", few: "товари", many: "товарів", other: "товару" }[productPlural.select(count)] ?? "товарів";
  return `${count} ${word}`;
}
