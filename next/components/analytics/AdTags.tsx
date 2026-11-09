'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useConsent } from '@/components/consent/ConsentProvider';
import { flushMeta, gtag } from '@/lib/ads';

type TagConfig = { gtm: string; pixel: string };

function addScript(src: string) {
  const script = document.createElement('script');
  script.async = true; script.src = src;
  document.head.appendChild(script);
}

/** Meta's base code without the inline snippet: queues fbq calls until fbevents.js loads. */
function loadPixel(id: string) {
  if (window.fbq) return;
  const fbq = function (...args: unknown[]) { if (fbq.callMethod) fbq.callMethod(...args); else fbq.queue.push(args); } as NonNullable<Window['fbq']>;
  fbq.push = fbq; fbq.loaded = true; fbq.version = '2.0'; fbq.queue = [];
  window.fbq = fbq; window._fbq = fbq;
  addScript('https://connect.facebook.net/en_US/fbevents.js');
  // Send only our explicit events, not automatic button clicks or page metadata.
  fbq('set', 'autoConfig', false, id);
  fbq('init', id);
  flushMeta();
}

/**
 * Google Tag Manager and the Meta Pixel, loaded only after consent (the cookie policy promises no third-party tags
 * without it). GTM loads once analytics or marketing is allowed and gets Google consent mode updates for each
 * category; the Pixel loads only with marketing consent and is revoked when it is withdrawn. IDs come from the
 * runtime env through /api/site-config, so they change without a rebuild.
 */
export default function AdTags() {
  const { choices, decided } = useConsent();
  const pathname = usePathname();
  const [config, setConfig] = useState<TagConfig | null>(null);
  const gtmLoaded = useRef(false);
  const lastPath = useRef('');
  const wanted = decided && (choices.analytics || choices.marketing);

  useEffect(() => {
    if (!wanted || config) return;
    let active = true;
    fetch('/api/site-config').then((reply) => reply.ok ? reply.json() : null).then((data) => { if (active && data) setConfig(data); }).catch(() => {});
    return () => { active = false; };
  }, [wanted, config]);

  useEffect(() => {
    if (!config) return;
    const granted = (on: boolean) => on ? 'granted' : 'denied';
    const state = { analytics_storage: granted(choices.analytics), ad_storage: granted(choices.marketing), ad_user_data: granted(choices.marketing), ad_personalization: granted(choices.marketing) };
    if (config.gtm && !gtmLoaded.current && wanted) {
      gtmLoaded.current = true;
      gtag('consent', 'default', { ...state, functionality_storage: 'granted', security_storage: 'granted' });
      window.dataLayer!.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
      addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(config.gtm)}`);
    } else if (gtmLoaded.current) gtag('consent', 'update', state);
    if (config.pixel && choices.marketing) {
      const first = !window.fbq;
      loadPixel(config.pixel);
      if (!first) window.fbq!('consent', 'grant');
    } else if (window.fbq) window.fbq('consent', 'revoke');
  }, [config, choices.analytics, choices.marketing, wanted]);

  // Pixel page views, including client-side navigation (GTM's GA4 tag counts these itself with history changes).
  useEffect(() => {
    if (!config?.pixel || !choices.marketing || !window.fbq || lastPath.current === pathname) return;
    lastPath.current = pathname;
    window.fbq('track', 'PageView');
  }, [config, choices.marketing, pathname]);
  return null;
}
