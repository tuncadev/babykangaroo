import { publishedCatalog } from '@/lib/catalog-export';
import { llmsCatalog } from '@/lib/llms';
import { getBusiness } from '@/lib/business';

// The whole published catalogue as Markdown for AI assistants: names, categories, retail prices, options, descriptions.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { products, variants, categories } = await publishedCatalog();
  return new Response(llmsCatalog(products, variants, categories, await getBusiness()), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
