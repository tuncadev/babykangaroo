import { uploadsUrl } from '@/lib/media';
import { wordpressHeaders } from '@/lib/wordpress';
import { NextRequest } from 'next/server';

// Streams WordPress uploads from the storefront domain. Server-side fetches carry no Referer,
// so the uploads hotlink rule lets them through while other sites stay blocked.
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml' };
const FORWARD = ['if-none-match', 'if-modified-since'];

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const type = TYPES[path.at(-1)?.split('.').pop()?.toLowerCase() ?? ''];
  if (!type || path.some((part) => !part || part === '.' || part === '..' || part.includes('\\'))) return new Response('Not found', { status: 404 });
  const headers = wordpressHeaders();
  for (const name of FORWARD) { const value = request.headers.get(name); if (value) headers.set(name, value); }
  try {
    const upstream = await fetch(uploadsUrl(path), { headers, cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (upstream.status === 304) return new Response(null, { status: 304, headers: passHeaders(upstream) });
    if (!upstream.ok || !upstream.body) return new Response('Not found', { status: upstream.status === 404 ? 404 : 502 });
    return new Response(upstream.body, { headers: { ...passHeaders(upstream), 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...(type === 'image/svg+xml' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}) } });
  } catch {
    return new Response('Image unavailable', { status: 502 });
  }
}

function passHeaders(upstream: Response): Record<string, string> {
  const result: Record<string, string> = { 'Cache-Control': 'public, max-age=2592000, stale-while-revalidate=86400' };
  for (const name of ['etag', 'last-modified', 'content-length']) { const value = upstream.headers.get(name); if (value) result[name] = value; }
  return result;
}
