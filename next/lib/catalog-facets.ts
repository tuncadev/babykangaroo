import type { Category, ProductSummary } from '@/lib/homepage-types';

/* Catalog filter model: pure functions shared by the catalog page and its filter panel. */

export type FilterKey = 'category' | 'collection' | 'size' | 'color' | 'option' | 'price';
export const FILTER_KEYS: FilterKey[] = ['category', 'collection', 'size', 'color', 'option', 'price'];
export type Selection = Record<FilterKey, string[]>;
export type Choice = { id: string; label: string; hex?: string };

export const emptySelection = (): Selection => ({ category: [], collection: [], size: [], color: [], option: [], price: [] });

/* ---------- prices ---------- */
export const PRICE_BUCKETS = [
  { id: '0-3000', label: 'До 3 000 ₴', min: 0, max: 3000 },
  { id: '3000-8000', label: '3 000 – 8 000 ₴', min: 3000, max: 8000 },
  { id: '8000-15000', label: '8 000 – 15 000 ₴', min: 8000, max: 15000 },
  { id: '15000-25000', label: '15 000 – 25 000 ₴', min: 15000, max: 25000 },
  { id: '25000-plus', label: 'Від 25 000 ₴', min: 25000, max: Infinity },
];

/* ---------- colours: many spellings and languages collapse into a few families ---------- */
const COLOR_FAMILIES: (Choice & { test: RegExp })[] = [
  { id: 'white', label: 'Білий', hex: '#ffffff', test: /біл|white/i },
  { id: 'graphite', label: 'Графіт', hex: '#454c4f', test: /графіт|graphite/i },
  { id: 'black', label: 'Чорний', hex: '#1d1f20', test: /чорн|black|блекрок/i },
  { id: 'grey', label: 'Сірий', hex: '#a2aaad', test: /сір|gr[ae]y/i },
  { id: 'beige', label: 'Бежевий', hex: '#dccaa8', test: /беж|beige|cappu|latte/i },
  { id: 'brown', label: 'Коричневий', hex: '#6d4b37', test: /chocolate|espresso|cocoa|коричн/i },
  { id: 'wood', label: 'Дуб Тахо', hex: '#b98d5f', test: /тахо|дуб|oak/i },
  { id: 'pink', label: 'Рожевий', hex: '#f0b7c4', test: /рожев|rose|pink/i },
  { id: 'red', label: 'Червоний', hex: '#d64545', test: /червон|\bred\b|wine|coral|корал/i },
  { id: 'blue', label: 'Синій', hex: '#2f5d9e', test: /син|blue|navy/i },
  { id: 'teal', label: 'Бірюзовий', hex: '#2bb3aa', test: /бірюз|turquoise|torquoise/i },
  { id: 'green', label: 'Зелений', hex: '#6aa84f', test: /зелен|green|лайм|lime/i },
  { id: 'yellow', label: 'Жовтий', hex: '#f2c94c', test: /жовт|yellow/i },
  { id: 'lavender', label: 'Лавандовий', hex: '#b9a3d8', test: /лаванд|lilac|lavender/i },
];

/* ---------- options a customer can choose on the product ---------- */
const OPTION_RULES: (Choice & { test: RegExp })[] = [
  { id: 'lift', label: 'Підйомний механізм', test: /механізм/i },
  { id: 'bumper', label: 'Захисний бортик', test: /захисний бортик/i },
  { id: 'led', label: 'LED-підсвітка', test: /led/i },
  { id: 'pillow', label: 'Додаткова подушка', test: /подушка/i },
  { id: 'mattress', label: 'Можна додати матрац', test: /додати матрац/i },
  { id: 'print', label: 'Фотодрук', test: /фотодрук/i },
];

const SIZE = /(\d{3,4})\s*[хx×*]\s*(\d{3,4})/i;
const isPositive = (value: string) => !/^без/i.test(value.trim());

export type Traits = { colors: Set<string>; sizes: Set<string>; options: Set<string> };

export function traitsOf(product: ProductSummary): Traits {
  const traits: Traits = { colors: new Set(), sizes: new Set(), options: new Set() };
  for (const attribute of product.attributes) {
    if (/колір/i.test(attribute.name)) {
      for (const value of attribute.values) {
        const family = COLOR_FAMILIES.find((item) => item.test.test(value));
        if (family) traits.colors.add(family.id);
      }
    } else if (/^розмір/i.test(attribute.name)) {
      for (const value of attribute.values) {
        const match = SIZE.exec(value);
        if (match) traits.sizes.add(`${match[1]}×${match[2]}`);
      }
    } else {
      // The lift option is called "Модифікація" on some products, so its values are checked too.
      const rule = OPTION_RULES.find((item) => item.test.test(attribute.name) || (item.id === 'lift' && attribute.values.some((value) => item.test.test(value))));
      if (rule && attribute.values.some(isPositive)) traits.options.add(rule.id);
    }
  }
  return traits;
}

/* ---------- taxonomy: type (heading) > sub-type (selectable); collections are a separate facet ---------- */
/** Categories that belong to the BED-ROOM collection, by name, so the facet does not depend on slugs. */
const collectionAlias = (category: Category) => (/bed-room/i.test(category.name) || category.name === 'Ліжка-кімнати' ? 'BED-ROOM' : undefined);
const collectionId = (label: string) => label.toLowerCase().replace(/[^a-zа-яіїє0-9]+/gi, '-');

export type TreeGroup = { parent: Category; children: Category[] };
export type Taxonomy = { tree: TreeGroup[]; collections: (Choice & { slugs: string[] })[]; collectionBySlug: Map<string, string>; childrenOf: Map<string, string[]> };

export function buildTaxonomy(categories: Category[]): Taxonomy {
  const tree = categories.filter((category) => category.count > 0).map((parent) => ({ parent, children: parent.children.filter((child) => child.count > 0) }));
  const byLabel = new Map<string, Set<string>>();
  const add = (label: string, slug: string) => { if (!byLabel.has(label)) byLabel.set(label, new Set()); byLabel.get(label)!.add(slug); };
  for (const { children } of tree) for (const child of children) {
    const alias = collectionAlias(child);
    if (alias) add(alias, child.slug);
    for (const leaf of child.children) add(collectionAlias(leaf) ?? leaf.name, leaf.slug);
  }
  const collections = [...byLabel].map(([label, slugs]) => ({ id: collectionId(label), label, slugs: [...slugs] })).sort((a, b) => a.label.localeCompare(b.label, 'uk'));
  const collectionBySlug = new Map<string, string>();
  for (const collection of collections) for (const slug of collection.slugs) collectionBySlug.set(slug, collection.id);
  const childrenOf = new Map(tree.map(({ parent, children }) => [parent.slug, children.length ? children.map((child) => child.slug) : [parent.slug]]));
  return { tree, collections, collectionBySlug, childrenOf };
}

/* Links from the menu use `?category=<slug>` for every level; translate them into the new model. */
export function fromCategoryParam(slug: string, taxonomy: Taxonomy): { category?: string[]; collection?: string } {
  const children = taxonomy.childrenOf.get(slug);
  if (children) return { category: children };
  const collection = taxonomy.collectionBySlug.get(slug);
  if (collection && !taxonomy.tree.some(({ children: list }) => list.some((child) => child.slug === slug))) {
    // A series category such as «Комоди Drive» means its furniture type AND the series.
    // The collection facet alone remains the way to browse every furniture type in Drive.
    const type = taxonomy.tree.flatMap(({ parent, children }) => children.length ? children : [parent])
      .find((category) => category.children.some((leaf) => leaf.slug === slug));
    return { category: type ? [type.slug] : undefined, collection };
  }
  return { category: [slug] };
}

/** Category slugs the filter can select: sub-types, or a type without sub-types. */
export const selectableCategories = (taxonomy: Taxonomy) => new Set(taxonomy.tree.flatMap(({ parent, children }) => children.length ? children.map((child) => child.slug) : [parent.slug]));

/** Category and collection filters for ?category= values (or a category page's own slug), limited to what the catalogue offers. */
export function categorySelection(slugs: string[], taxonomy: Taxonomy): Pick<Selection, 'category' | 'collection'> {
  const categories = selectableCategories(taxonomy), collections = new Set(taxonomy.collections.map((item) => item.id));
  const selection: Pick<Selection, 'category' | 'collection'> = { category: [], collection: [] };
  for (const slug of slugs) {
    const { category, collection } = fromCategoryParam(slug, taxonomy);
    if (category) selection.category.push(...category.filter((id) => categories.has(id)));
    if (collection && collections.has(collection)) selection.collection.push(collection);
  }
  return { category: [...new Set(selection.category)], collection: [...new Set(selection.collection)] };
}

/** The same initial category selection for the grid, metadata, structured data and share cards. */
export function categoryProducts<T extends ProductSummary>(products: T[], categories: Category[], category?: Category): T[] {
  const taxonomy = buildTaxonomy(categories);
  const selection = { ...emptySelection(), ...(category ? categorySelection([category.slug], taxonomy) : {}) };
  return products.filter((product) => !product.draft && matches({ product, traits: traitsOf(product) }, selection, taxonomy));
}

/* ---------- matching and live counts ---------- */
export type Indexed = { product: ProductSummary; traits: Traits };

function hasChoice(item: Indexed, key: FilterKey, id: string, taxonomy: Taxonomy): boolean {
  const { product, traits } = item;
  switch (key) {
    case 'category': return product.categorySlugs.includes(id);
    case 'collection': return (taxonomy.collections.find((collection) => collection.id === id)?.slugs ?? []).some((slug) => product.categorySlugs.includes(slug));
    case 'color': return traits.colors.has(id);
    case 'size': return traits.sizes.has(id);
    case 'option': return traits.options.has(id);
    case 'price': {
      const bucket = PRICE_BUCKETS.find((item) => item.id === id);
      return !!bucket && product.price !== null && product.price >= bucket.min && product.price < bucket.max;
    }
  }
}

export function matches(item: Indexed, selection: Selection, taxonomy: Taxonomy, skip?: FilterKey): boolean {
  return FILTER_KEYS.every((key) => key === skip || !selection[key].length || selection[key].some((id) => hasChoice(item, key, id, taxonomy)));
}

/* How many products would be shown if `id` were (also) chosen in `key`, with every other filter unchanged. */
export function countChoice(items: Indexed[], selection: Selection, taxonomy: Taxonomy, key: FilterKey, id: string, text: (item: Indexed) => boolean): number {
  return items.filter((item) => text(item) && matches(item, selection, taxonomy, key) && hasChoice(item, key, id, taxonomy)).length;
}

/* ---------- choice lists available in the current catalog ---------- */
export function availableChoices(items: Indexed[]) {
  const colors = COLOR_FAMILIES.filter((family) => items.some((item) => item.traits.colors.has(family.id)));
  const sizeIds = [...new Set(items.flatMap((item) => [...item.traits.sizes]))].sort((a, b) => {
    const [a1, a2] = a.split('×').map(Number), [b1, b2] = b.split('×').map(Number);
    return a1 - b1 || a2 - b2;
  });
  const sizes = sizeIds.map((id) => ({ id, label: id.replace('×', ' × ') + ' мм' }));
  const options = OPTION_RULES.filter((rule) => items.some((item) => item.traits.options.has(rule.id)));
  return { colors, sizes, options };
}

export function labelFor(key: FilterKey, id: string, taxonomy: Taxonomy): string {
  if (key === 'category') return taxonomy.tree.flatMap(({ parent, children }) => children.length ? children : [parent]).find((category) => category.slug === id)?.name ?? id;
  if (key === 'collection') return taxonomy.collections.find((collection) => collection.id === id)?.label ?? id;
  if (key === 'color') return COLOR_FAMILIES.find((family) => family.id === id)?.label ?? id;
  if (key === 'size') return id.replace('×', ' × ') + ' мм';
  if (key === 'option') return OPTION_RULES.find((rule) => rule.id === id)?.label ?? id;
  return PRICE_BUCKETS.find((bucket) => bucket.id === id)?.label ?? id;
}
