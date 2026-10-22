'use client';
import type { ImgHTMLAttributes } from 'react';

/** Above-the-fold <img> of a page that other pages link to (the home hero's first slide).
 * React's RSC renderer turns every non-lazy <img> of a server component into an image preload hint
 * inside the route payload; when another page prefetches that route (the logo link to «/»), the hint
 * becomes a <link rel=preload> there and Chrome warns that it went unused. Rendered from a client
 * component the payload carries no hint, while the page's own HTML keeps the high-priority preload. */
export default function HeroImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  return <img {...props} />;
}
