import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { MEDIA_PREFIX, uploadsUrl } from './media';
import { wordpressHeaders } from './wordpress';
import { site } from './site';
import { SHARE_SIZE } from './seo';
import type { ShareCardData as ShareCard } from './share-cards';

/**
 * Share cards for links posted in messengers and social networks (Open Graph / Twitter): a 1200×630 JPEG with the
 * photo on a white card, the wordmark, the name and the price, on the light «Світанок» background. Product photos are
 * WebP, which some preview clients skip and satori cannot draw, so sharp places the photo onto the card satori renders.
 * Routes: app/og/product/[file], app/og/category/[file]; both are cached like the pages (ISR).
 */

/** Photo area inside the white card (x, y, width, height); the card itself is drawn 20 px larger on every side. */
const PHOTO = { left: 60, top: 60, width: 500, height: 510 } as const;
const NAVY = '#17405e';
const BRAND_NAVY = '#022335';
const RED = '#dc2626';
const SLATE = '#5b7488';

let fonts: Promise<{ name: string; data: Buffer; weight: 500 | 700 }[]> | undefined;
/** RozetkaWeb (site text) and Poppins (wordmark) as TTF copies of public/fonts; satori reads no WOFF2. */
function loadFonts() {
  const file = (name: string) => readFile(join(process.cwd(), 'assets/og', name));
  return (fonts ??= Promise.all([
    file('RozetkaWeb-Medium.ttf').then((data) => ({ name: 'Rozetka', data, weight: 500 as const })),
    file('RozetkaWeb-Bold.ttf').then((data) => ({ name: 'Rozetka', data, weight: 700 as const })),
    file('Poppins-Bold.ttf').then((data) => ({ name: 'Poppins', data, weight: 700 as const })),
  ]).catch((error) => { fonts = undefined; throw error; }));
}

/**
 * The original upload behind a /media/… path, straight from WordPress (no round trip through the storefront).
 * force-cache: `no-store` would make the cached card route dynamic, and an upload never changes under the same name.
 */
async function photoBytes(src?: string): Promise<Buffer | undefined> {
  if (!src?.startsWith(MEDIA_PREFIX)) return undefined;
  const path = src.slice(MEDIA_PREFIX.length).split(/[?#]/)[0].split('/').map((part) => decodeURIComponent(part));
  if (path.some((part) => !part || part === '.' || part === '..')) return undefined;
  try {
    const response = await fetch(uploadsUrl(path), { headers: wordpressHeaders(), cache: 'force-cache', signal: AbortSignal.timeout(15000) });
    return response.ok ? Buffer.from(await response.arrayBuffer()) : undefined;
  } catch {
    return undefined;
  }
}

function Card({ title, kicker, price, note, photo }: Omit<ShareCard, 'photo'> & { photo: boolean }) {
  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', padding: 40, gap: 44, background: 'linear-gradient(180deg, #e3f0f8 0%, #d6e9f4 100%)', fontFamily: 'Rozetka', color: NAVY }}>
      {photo && <div style={{ display: 'flex', width: PHOTO.width + 40, height: PHOTO.height + 40, background: '#fff', borderRadius: 28, boxShadow: '0 10px 30px rgba(2, 35, 53, 0.08)' }} />}
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', flex: 1, padding: '12px 0' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontFamily: 'Poppins', fontWeight: 700, fontSize: 44, lineHeight: 1, color: BRAND_NAVY }}>Baby<span style={{ color: RED }}>Kangaroo</span></div>
          <div style={{ display: 'flex', marginTop: 10, fontSize: 17, fontWeight: 500, letterSpacing: 3, color: NAVY }}>{site.tagline.toUpperCase()}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {kicker && <div style={{ display: 'flex', fontSize: 24, fontWeight: 500, color: SLATE, marginBottom: 12 }}>{kicker}</div>}
          <div style={{ display: 'block', fontSize: title.length > 60 ? 40 : 50, fontWeight: 700, lineHeight: 1.12, lineClamp: 4 }}>{title}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          {price && <div style={{ display: 'flex', padding: '14px 30px', borderRadius: 999, background: NAVY, color: '#fff', fontSize: 34, fontWeight: 700 }}>{price}</div>}
          {note && <div style={{ display: 'flex', fontSize: 22, fontWeight: 500, color: SLATE }}>{note}</div>}
        </div>
      </div>
    </div>
  );
}

/** The share card as JPEG (PNG only if sharp cannot be loaded, without the photo). */
export async function renderShareCard(card: ShareCard): Promise<{ body: Uint8Array; type: string }> {
  const [sharp, photo] = await Promise.all([
    import('sharp').then((module) => module.default).catch(() => undefined),
    photoBytes(card.photo),
  ]);
  // A photo sharp cannot read is dropped, so the card is drawn without its white frame.
  const fitted = sharp && photo
    ? await sharp(photo).resize(PHOTO.width, PHOTO.height, { fit: 'inside' }).flatten({ background: '#ffffff' }).png().toBuffer({ resolveWithObject: true }).catch(() => undefined)
    : undefined;
  const png = Buffer.from(await new ImageResponse(<Card {...card} photo={!!fitted} />, { ...SHARE_SIZE, fonts: await loadFonts() }).arrayBuffer());
  if (!sharp) return { body: png, type: 'image/png' };
  const composite = fitted ? [{
    input: fitted.data,
    left: PHOTO.left + Math.round((PHOTO.width - fitted.info.width) / 2),
    top: PHOTO.top + Math.round((PHOTO.height - fitted.info.height) / 2),
  }] : [];
  const jpeg = await sharp(png).composite(composite).flatten({ background: '#ffffff' }).jpeg({ quality: 84, progressive: true }).toBuffer();
  return { body: jpeg, type: 'image/jpeg' };
}

/** HTTP response for a share card; errors are not cached (500), so the next request tries again. */
export async function shareCardResponse(card: ShareCard | undefined): Promise<Response> {
  if (!card) return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const { body, type } = await renderShareCard(card);
  return new Response(body as BodyInit, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' } });
}
