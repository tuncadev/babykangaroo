import { getImageProps } from 'next/image';

// Product photos are stored at up to 1024 px but shown far smaller (cards ~150–300 px).
// The built-in optimizer (/_next/image, configured in next.config.ts) serves each screen a resized WebP,
// while the approved <img> markup and classes stay exactly as in html/.
const OPTIMIZABLE = /^\/(media|images)\/[^?#]+\.(jpe?g|png|webp)$/i;

/** Common `sizes` hints for the storefront layouts: the drawn photo width, not the card box
 * (product photos sit inside 8% padding with object-fit: contain, category photos inside 14 px). */
export const SIZES = {
  card: '(max-width: 800px) 38vw, (max-width: 1100px) 21vw, 200px',
  category: '(max-width: 760px) 38vw, (max-width: 1100px) 18vw, 215px',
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
