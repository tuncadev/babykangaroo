import { getStorefrontData } from '@/lib/storefront-data';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import CatalogPage from './CatalogPage';
export default async function CatalogRoute({ variant }: { variant: 1 | 2 | 3 }) {
  const data = await getStorefrontData();
  return <StorefrontShell><CatalogPage variant={variant} products={data.products} categories={data.categories} unavailable={data.unavailable} /></StorefrontShell>;
}
