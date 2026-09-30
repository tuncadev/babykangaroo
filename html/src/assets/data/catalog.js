// Presentation fixtures based on supplied prototype. Not live price/stock data.
export const products = [
  {
    id: "brooklyn",
    name: "Ліжко Brooklyn",
    category: "beds",
    categoryLabel: "Ліжко із захисним бортиком",
    image: "/images/bed-brooklyn.webp",
    price: 10190,
    currency: "UAH",
    color: "Рожевий / білий",
    description:
      "Затишний куточок для сну, читання й маленьких секретів. Модель із м’якою спинкою та висувними шухлядами.",
    swatches: ["#cf8e9f", "#b7b4ad", "#8d9ba4"],
  },
  {
    id: "sofia",
    name: "Ліжко Sofia",
    category: "beds",
    categoryLabel: "М’яке дитяче ліжко",
    image: "/images/bed-sofia.webp",
    price: 8365,
    currency: "UAH",
    color: "Рожевий / білий",
    description:
      "Виразна м’яка спинка, світлий корпус і місце для улюблених речей. Для кімнати з власним характером.",
    swatches: ["#d27e94", "#c3b9aa", "#899c96"],
  },
  {
    id: "bedroom",
    name: "Кімната BED-ROOM №5",
    category: "rooms",
    categoryLabel: "Комплект дитячих меблів",
    image: "/images/room-gray.webp",
    price: 14783,
    currency: "UAH",
    color: "Сірий / білий",
    description:
      "Спальне місце, сходинки та зберігання в одній композиції. Ідея для продуманого дитячого простору.",
    swatches: ["#c3c4c1", "#dad2c0", "#a7b6ac"],
  },
  {
    id: "malyatko",
    name: "Крісло «Малятко»",
    category: "chairs",
    categoryLabel: "Дитяче крісло",
    image: "/images/chair-malyatko.jpeg",
    price: 7300,
    currency: "UAH",
    color: "Чорний / сірий",
    description:
      "Власне місце для книжок, відпочинку та улюблених історій. Компактний формат для дитячої кімнати.",
    swatches: ["#343434", "#a79f91", "#879493"],
  },
];
export const categories = [
  {
    id: "beds",
    title: "Ліжка",
    caption: "Для солодких снів",
    image: "/images/bed-lavender.jpeg",
    className: "lavender",
  },
  {
    id: "rooms",
    title: "Дитячі кімнати",
    caption: "Усе складається в історію",
    image: "/images/room-gray.webp",
    className: "sage",
  },
  {
    id: "chairs",
    title: "Крісла та дивани",
    caption: "Маленьке місце для себе",
    image: "/images/chair-malyatko.jpeg",
    className: "peach",
  },
  {
    id: "mattresses",
    title: "Матраци",
    caption: "Основа доброго ранку",
    image: null,
    className: "sand",
  },
];
export const money = (value) =>
  new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 }).format(value) +
  " ₴";
export const priceBuckets = [
  { id: "under-8000", label: "До 8 000 ₴", min: 0, max: 8000 },
  { id: "8000-12000", label: "8 000–12 000 ₴", min: 8000, max: 12000 },
  { id: "12000-plus", label: "Від 12 000 ₴", min: 12000, max: Infinity },
];
export const colorFamily = (color) => color.split("/")[0].trim();
export const colorFamilies = [
  ...new Set(products.map((product) => colorFamily(product.color))),
].sort((a, b) => a.localeCompare(b, "uk"));
