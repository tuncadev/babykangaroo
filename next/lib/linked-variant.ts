import type { ProductOptions, ProductStockStatus } from './commerce-types';

/** Restore only an exact server-selected ID whose explicit live attributes are selectable. */
export function linkedVariantChoice(options: ProductOptions, productId: number, variationId: number) {
  if (options.id !== productId) return null;
  const matches = options.variations.filter((item) => item.id === variationId);
  if (matches.length !== 1) return null;
  const variation = matches[0];
  const choices: Record<string, string> = {};
  const labels: string[] = [];
  // An empty/missing value is a WooCommerce wildcard. An explicit value
  // outside the current parent's selectable domain is not a wildcard.
  for (const [key, value] of Object.entries(variation.attributes)) {
    if (value === '') continue;
    const attribute = options.attributes.find((item) => item.key === key);
    if (!attribute?.options.some((option) => option.value === value)) return null;
  }
  for (const attribute of options.attributes) {
    const value = variation.attributes[attribute.key];
    if (!value) continue;
    const option = attribute.options.find((item) => item.value === value);
    if (!option) return null;
    choices[attribute.key] = option.value;
    labels.push(option.label);
  }
  return { variation, choices, labels };
}

/** A same-option choice or a compatible wildcard must not release the exact ID. */
export function retainsLinkedId(options: ProductOptions, id: number, selection: Record<string, string>) {
  const variation = options.variations.find((item) => item.id === id);
  return !!variation && options.attributes.every(({ key }) =>
    !variation.attributes[key] || variation.attributes[key] === selection[key]);
}

/** A pinned ID stays exact even before all wildcard choices are filled. Never fall back if it vanishes. */
export function purchaseChoice(options: ProductOptions | null, selection: Record<string, string>, linkedId: number | null) {
  if (!options) return undefined;
  if (linkedId !== null) {
    return retainsLinkedId(options, linkedId, selection) ? options.variations.find((variation) => variation.id === linkedId) : undefined;
  }
  if (!options.attributes.every(({ key }) => !!selection[key])) return undefined;
  return options.variations.find((variation) => options.attributes.every(({ key }) =>
    !variation.attributes[key] || variation.attributes[key] === selection[key]));
}

export type LinkedVerificationIssue = 'unavailable' | 'unverified';
export function linkedVerificationState(price: number | null, stockStatus?: ProductStockStatus | null, attributes?: string[], issue?: LinkedVerificationIssue) {
  const problem = issue ?? (price === null ? 'unavailable' : null);
  if (problem) return { price: null, stockStatus: null, attributes: [] as string[],
    notice: problem === 'unverified' ? 'Не вдалося перевірити варіант' : 'Варіант недоступний' };
  return { price, stockStatus: stockStatus ?? null, attributes: attributes ?? [], notice: null };
}
