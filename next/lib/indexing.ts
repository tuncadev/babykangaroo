/**
 * Search-engine indexing is off until the owner decides (planned for phase 3): STOREFRONT_INDEXING=on in the
 * storefront environment (production: shared/next.env.production) turns it on after a Node restart.
 */
export const indexingAllowed = () => process.env.STOREFRONT_INDEXING === 'on';
