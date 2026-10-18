import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${site.name} — ${site.tagline}`, short_name: site.name, lang: site.language,
    start_url: '/', display: 'browser',
    // «Світанок» header and the dark blue of buttons.
    background_color: '#eaf5fc', theme_color: '#eaf5fc',
    // Logo mark «Ліжечко» (owner choice 2026-10-18, html/logo-examples.html example 4).
    icons: [
      { src: '/favicon.ico', sizes: '16x16 32x32 48x48', type: 'image/x-icon' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
