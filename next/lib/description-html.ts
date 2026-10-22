// Product descriptions are HTML stored in WordPress. Their spec tables sit in
// <div class="table-scroll"> wrappers that scroll sideways on narrow screens, so each
// wrapper becomes a focusable, labelled region that keyboard users can scroll (WCAG 2.1.1).
const SCROLL_WRAPPER = /<div(\s[^>]*?)?\sclass\s*=\s*(["'])\s*table-scroll\s*\2([^>]*)>/gi;
const HEADING = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi;
const FALLBACK_LABEL = 'Таблиця, прокручується вбік';

function headingText(html: string): string {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function attribute(value: string): string {
  return value.replace(/&(?!(?:[a-z]+|#\d+|#x[\da-f]+);)/gi, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** Adds tabindex, role and an accessible name to every scrolling table wrapper. */
export function accessibleDescriptionHtml(html: string): string {
  if (!html.includes('table-scroll')) return html;
  return html.replace(SCROLL_WRAPPER, (match, before: string | undefined, _quote: string, after: string, offset: number) => {
    const attrs = `${before ?? ''} ${after}`;
    if (/\btabindex\s*=/i.test(attrs)) return match;
    let label = '';
    for (const heading of html.slice(0, offset).matchAll(HEADING)) label = headingText(heading[1]);
    const name = label ? `${label}: таблиця, прокручується вбік` : FALLBACK_LABEL;
    return `<div${before ?? ''} class="table-scroll" tabindex="0" role="region" aria-label="${attribute(name)}"${after}>`;
  });
}
