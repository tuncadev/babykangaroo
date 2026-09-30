export type Copy = Record<string, string>;
export type Product = {
  id: number; name: string; slug: string; image: string; imageAlt: string;
  gallery: string[]; price: number | null; variable: boolean; draft: boolean;
  category: string; categoryIds: number[]; categorySlugs: string[]; categoryLabel: string; description: string;
  excerpt: string; descriptionHtml: string;
  attributes: { name: string; values: string[] }[];
};
export type Selections = Partial<Record<'collection' | 'fan' | 'editorial', number[]>>;
export const money = (value: number) => new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(value) + ' ₴';

export type Category = {
  id: number; parent: number; name: string; slug: string; url: string;
  description: string; image: string; count: number; children: Category[];
};
