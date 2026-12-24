/** The variant API supplies an exact-row-owned main and extras. Older/missing evidence is not proof. */
export function variantImages(variant: { image: string; gallery?: string[] }): string[] {
  if (typeof variant.image !== 'string' || !variant.image.trim() || !Array.isArray(variant.gallery)) return [];
  return [...new Set([variant.image, ...variant.gallery.filter((url) => typeof url === 'string' && url.trim())])];
}

/** Never replace a complete feed with a partial set of missing-media offers. */
export function variantMediaComplete(variants: { image: string; gallery?: string[] }[]): boolean {
  return variants.every((variant) => variantImages(variant).length > 0);
}

/** null keeps initial generic/SSR media while loading; [] explicitly removes stale or unproven media. */
export function variantGalleryUpdate(variant: { image: string; gallery?: string[] } | undefined,
  { engaged, exact, failed }: { engaged: boolean; exact: boolean; failed: boolean }): string[] | null {
  if (variant) return variantImages(variant);
  return engaged || (exact && failed) ? [] : null;
}
