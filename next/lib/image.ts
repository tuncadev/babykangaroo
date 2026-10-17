import { getImageProps } from 'next/image';

// Product photos are stored at up to 1024 px but shown far smaller (cards ~150–300 px).
// The built-in optimizer (/_next/image, configured in next.config.ts) serves each screen a resized WebP,
// while the approved <img> markup and classes stay exactly as in html/.
const OPTIMIZABLE = /^\/(media|images)\/[^?#]+\.(jpe?g|png|webp)$/i;

/** Common `sizes` hints for the storefront layouts. */
export const SIZES = {
  card: '(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 320px',
  thumb: '96px',
  half: '(max-width: 768px) 100vw, 50vw',
  full: '100vw',
} as const;

/** `src` + `srcSet` + `sizes` for an <img>; files the optimizer cannot handle keep their plain `src`. */
export function responsive(src: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!OPTIMIZABLE.test(src)) return { src };
  const { props } = getImageProps({ src, alt: '', fill: true, sizes });
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes };
}
