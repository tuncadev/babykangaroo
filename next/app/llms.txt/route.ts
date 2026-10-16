import { getHomepage } from '@/lib/homepage';
import { llmsSummary } from '@/lib/llms';

// Short Markdown guide to the shop for AI assistants (llmstxt.org), from live category data.
export const dynamic = 'force-dynamic';

export async function GET() {
  const { categories, unavailable } = await getHomepage();
  if (unavailable) return new Response('Catalog temporarily unavailable', { status: 503 });
  return new Response(llmsSummary(categories), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=900' } });
}
