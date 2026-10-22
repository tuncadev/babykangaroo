export type Copy = Record<string, string>;
export type Product = {
  id: number; name: string; slug: string; image: string; imageAlt: string;
  gallery: string[]; price: number | null; variable: boolean; draft: boolean;
  /** Highest variation price (equals price for simple products); SKU, WooCommerce stock status and ISO last change for search engines. */
  priceMax: number | null; sku: string; stockStatus: string; modified: string;
  category: string; categoryIds: number[]; categorySlugs: string[]; categoryLabel: string; description: string;
  excerpt: string; descriptionHtml: string;
  attributes: { name: string; values: string[] }[];
};
/**
 * What client components get of a product: cards, search, filters and the quick-view header. The full description,
 * gallery and short text stay on the server (quick view loads them from /api/products/<id>), which keeps every
 * page's HTML small (performance plan 2026-10-17).
 */
export type ProductSummary = Omit<Product, 'descriptionHtml' | 'gallery' | 'excerpt' | 'sku' | 'modified' | 'stockStatus' | 'priceMax'>;
export type Selections = Partial<Record<'collection' | 'fan' | 'editorial', number[]>>;
/** Gallery photo alt from the product alt: the main photo gets it as is, later positions get « — фото N»; other photos (a variation's) get the product alt. */
export function photoAlt(src: string, gallery: string[], imageAlt: string): string {
  const index = gallery.indexOf(src);
  return index > 0 ? `${imageAlt} — фото ${index + 1}` : imageAlt;
}
export const money = (value: number) => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(value) + ' ₴';

export type Category = {
  id: number; parent: number; name: string; slug: string; url: string;
  description: string; image: string; count: number; children: Category[];
  /** Homepage options from Products → Categories: card position («Кожній мрії…»), starred first in the grid, hidden from the homepage. */
  homeCard: number | null; homeStarred: boolean; homeHidden: boolean;
  /** Latest change of a product in the category (ISO), for sitemaps. */
  modified: string;
};

/** Every category of the tree, parents before children. */
export const flatCategories = (items: Category[]): Category[] => items.flatMap((item) => [item, ...flatCategories(item.children)]);

/**
 * The homepage's view of the catalogue (owner decisions 2026-10-16): products of hidden categories stay off
 * the homepage, the cards are the first 10 categories by card position, and products of starred categories
 * open the default grid.
 */
export function homepageCatalog<T extends ProductSummary>(products: T[], categories: Category[], selected: number[]) {
  const flat = flatCategories(categories);
  const hidden = new Set(flat.filter((item) => item.homeHidden).map((item) => item.slug));
  const starred = flat.filter((item) => item.homeStarred).map((item) => item.slug);
  const visible = products.filter((product) => !product.categorySlugs.some((slug) => hidden.has(slug)));
  const base = selected.length ? selected.map((id) => visible.find((product) => product.id === id)).filter((product): product is T => !!product) : visible;
  const rank = (product: ProductSummary) => { const index = starred.findIndex((slug) => product.categorySlugs.includes(slug)); return index < 0 ? starred.length : index; };
  const grid = base.map((product, index) => ({ product, index })).sort((a, b) => rank(a.product) - rank(b.product) || a.index - b.index).map(({ product }) => product.id);
  const prune = (items: Category[]): Category[] => items.filter((item) => !item.homeHidden).map((item) => ({ ...item, children: prune(item.children) }));
  const cards = flat.filter((item) => item.homeCard !== null && !item.homeHidden).sort((a, b) => (a.homeCard ?? 0) - (b.homeCard ?? 0)).slice(0, 10);
  return { products: visible, grid, tabs: prune(categories), cards };
}
