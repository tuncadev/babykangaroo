import type { ReactNode } from 'react';
import Link from 'next/link';

/** html/src/components/account/hero.ejs */
export default function AccountHero({ breadcrumb, parent, eyebrow, title, lead, aside }: {
  breadcrumb: string; parent?: { href: string; label: string }; eyebrow: string; title: ReactNode; lead?: ReactNode; aside?: ReactNode;
}) {
  return <section className="container account-hero">
    <nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span>{parent && <><Link href={parent.href}>{parent.label}</Link><span>/</span></>}<span>{breadcrumb}</span></nav>
    <div className="account-hero-content">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {lead && <p className="account-hero-lead">{lead}</p>}
      </div>
      {aside && <div className="account-hero-aside">{aside}</div>}
    </div>
  </section>;
}
