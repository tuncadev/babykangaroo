import { FILTER_KEYS } from '@/lib/catalog-facets';

export const CATALOG_PAGE_SIZE = 24;
export type CatalogQuery = Record<string, string | string[] | undefined>;

export function catalogPageNumber(value: string | string[] | undefined): number {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return 1;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : 1;
}

export const catalogPageCount = (items: number) => Math.max(1, Math.ceil(items / CATALOG_PAGE_SIZE));

export const catalogPagePath = (path: string, page: number) => page === 1 ? path : `${path}?page=${page}`;

export function catalogPageItems<T>(items: T[], page: number): T[] {
  return items.slice((page - 1) * CATALOG_PAGE_SIZE, page * CATALOG_PAGE_SIZE);
}

export function catalogPagination(query: CatalogQuery, path: string, items: number) {
  const filtered = [...FILTER_KEYS, 'q', 'sort'].some((key) => query[key] !== undefined);
  const parsed = catalogPageNumber(query.page);
  const invalid = query.page !== undefined && (query.page !== String(parsed) || parsed > catalogPageCount(items));
  const page = filtered || invalid ? 1 : parsed;
  return {
    page,
    path: catalogPagePath(path, page),
    // Filtered and malformed URLs are not new indexable collections.
    noindex: filtered || invalid,
  };
}
