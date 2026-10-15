import 'server-only';
// WordPress media is served through the storefront at /media/* (app/media/[...path]/route.ts),
// so no backend URL reaches the browser. Other backend links become site-relative.
const UPLOADS = '/wp-content/uploads/';
export const MEDIA_PREFIX = '/media/';

function wordpressOrigin(): URL {
  return new URL(process.env.WORDPRESS_URL ?? 'https://wp.kangaroo.local');
}

let pattern: RegExp | undefined;
function backendUrlPattern(): RegExp {
  // Matches http(s) or protocol-relative URLs on the backend host, with or without JSON-escaped slashes.
  const host = wordpressOrigin().host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return (pattern ??= new RegExp(`(?:https?:)?\\\\?/\\\\?/${host}(?=[\\\\/"'\\s?#)]|$)(\\\\?/[^"'\\s)<>]*)?`, 'gi'));
}

/** Rewrites backend URLs inside a string (plain URLs, HTML, srcset or JSON text). */
export function publicMediaText(text: string): string {
  return text.replace(backendUrlPattern(), (_match, path: string | undefined) => {
    const escaped = path?.includes('\\/') ?? false;
    const plain = (path ?? '/').replaceAll('\\/', '/');
    const local = plain.startsWith(UPLOADS) ? MEDIA_PREFIX + plain.slice(UPLOADS.length) : plain;
    return escaped ? local.replaceAll('/', '\\/') : local;
  });
}

/** Deep-rewrites every string in API data before it is rendered or sent to the browser. */
export function publicMedia<T>(value: T): T {
  if (typeof value === 'string') return publicMediaText(value) as T;
  if (Array.isArray(value)) return value.map(publicMedia) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, publicMedia(item)])) as T;
  return value;
}

export function uploadsUrl(path: string[]): URL {
  return new URL(UPLOADS + path.map(encodeURIComponent).join('/'), wordpressOrigin());
}
