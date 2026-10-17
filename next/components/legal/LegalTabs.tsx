'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

const ActiveDocument = createContext('');

/** Picks the document from the URL hash: #<document> or #<document>-<section>; any other hash keeps the current one. */
function documentFor(hash: string, slugs: string[]): { slug: string; target: string } | null {
  const id = decodeURIComponent(hash.replace(/^#/, ''));
  if (!id) return null;
  if (slugs.includes(id)) return { slug: id, target: '' };
  const slug = document.getElementById(id)?.closest<HTMLElement>('[data-legal-doc]')?.dataset.legalDoc;
  return slug ? { slug, target: id } : null;
}

/** All documents are rendered on the server; this only shows one at a time and follows the hash (also after next/link clicks). */
export function LegalTabsProvider({ slugs, children }: { slugs: string[]; children: ReactNode }) {
  const [active, setActive] = useState(slugs[0]);
  useEffect(() => {
    const sync = () => {
      const found = documentFor(window.location.hash, slugs);
      if (!found) return;
      setActive(found.slug);
      // Two frames: the panel must be shown before it can be scrolled to.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        // A document goes to its start; the sticky tab bar itself is always «in view», so it can't be the target.
        const target = document.getElementById(found.target || `legal-panel-${found.slug}`);
        target?.scrollIntoView({ block: 'start' });
      }));
    };
    // next/link and same-hash clicks fire no hashchange; only links with a hash re-sync, never other clicks.
    const afterClick = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.('a[href*="#"]')) setTimeout(sync, 0);
    };
    sync();
    window.addEventListener('hashchange', sync);
    document.addEventListener('click', afterClick);
    return () => { window.removeEventListener('hashchange', sync); document.removeEventListener('click', afterClick); };
  }, [slugs]);
  return <ActiveDocument.Provider value={active}>{children}</ActiveDocument.Provider>;
}

export function LegalTab({ slug, index, label }: { slug: string; index: number; label: string }) {
  const selected = useContext(ActiveDocument) === slug;
  return <a className={`legal-tabs__tab${selected ? ' is-active' : ''}`} href={`#${slug}`} role="tab" aria-selected={selected} aria-controls={`legal-panel-${slug}`}>
    <span>{String(index + 1).padStart(2, '0')}</span>{label}
  </a>;
}

export function LegalPanel({ slug, children }: { slug: string; children: ReactNode }) {
  const hidden = useContext(ActiveDocument) !== slug;
  return <div className="legal-panel" id={`legal-panel-${slug}`} role="tabpanel" data-legal-doc={slug} hidden={hidden}>{children}</div>;
}

export function LegalPrintButton() {
  return <button type="button" className="legal-document__print" onClick={() => window.print()}>Зберегти PDF</button>;
}
