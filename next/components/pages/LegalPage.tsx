import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import JsonLd from '@/components/seo/JsonLd';
import { LegalPanel, LegalPrintButton, LegalTab, LegalTabsProvider } from '@/components/legal/LegalTabs';
import { breadcrumbSchema } from '@/lib/schema';
import { formatLegalDate, legalDocuments, legalText, legalUpdated, sellerDetails, type LegalBlock, type LegalDocument } from '@/lib/legal';

const number = (i: number) => String(i + 1).padStart(2, '0');

function Block({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case 'h3': return <h3>{legalText(block.text)}</h3>;
    case 'list': return <ul>{block.items.map((item) => <li key={item}>{legalText(item)}</li>)}</ul>;
    case 'table': return <div className="legal-table"><table><thead><tr>{block.head.map((cell) => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
      <tbody>{block.rows.map((row) => <tr key={row[0]}>{row.map((cell, i) => <td key={i}>{legalText(cell)}</td>)}</tr>)}</tbody></table></div>;
    case 'seller': return <dl className="legal-seller">{sellerDetails.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
    default: return <p>{legalText(block.text)}</p>;
  }
}

function Document({ doc, next }: { doc: LegalDocument; next: LegalDocument }) {
  return <div className="legal-document__layout">
    <aside className="legal-document__sidebar"><div className="legal-document__sidebar-inner">
      <p className="legal-document__nav-label">У цьому документі</p>
      <nav className="legal-document__nav" aria-label={`Розділи: ${doc.title}`}>{doc.sections.map((section, i) => <a key={section.id} href={`#${doc.slug}-${section.id}`}><span>{number(i)}</span>{section.title}</a>)}</nav>
      <div className="legal-document__switcher"><span>Наступний документ</span><a href={`#${next.slug}`}>{next.title}<i aria-hidden="true">→</i></a></div>
    </div></aside>
    <article className="legal-document__content" aria-labelledby={`${doc.slug}-title`}>
      <header className="legal-document__content-header"><span>BabyKangaroo · редакція від {formatLegalDate(legalUpdated)}</span><LegalPrintButton /></header>
      <div className="legal-document__intro"><h2 id={`${doc.slug}-title`}>{doc.title}</h2><p>{legalText(doc.lead)}</p></div>
      {doc.sections.map((section, i) => <section className="legal-section" id={`${doc.slug}-${section.id}`} key={section.id} aria-labelledby={`${doc.slug}-${section.id}-title`}>
        <header className="legal-section__heading"><span aria-hidden="true">{number(i)}</span><h3 id={`${doc.slug}-${section.id}-title`}>{section.title}</h3></header>
        <div className="legal-section__body">{section.blocks.map((block, n) => <Block key={n} block={block} />)}</div>
      </section>)}
      <footer className="legal-document__end"><span>Кінець документа</span><a href="#legal-tabs">До документів ↑</a></footer>
    </article>
  </div>;
}

/** /legal: every shop document on one page, switched by tabs (maruderm-style layout in the «Світанок» palette). */
export default function LegalPage() {
  const slugs = legalDocuments.map((doc) => doc.slug);
  return <StorefrontShell><JsonLd data={breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Правила магазину', path: '/legal' }])} /><main id="main" className="legal-page">
    <section className="legal-hero" aria-labelledby="legal-page-title"><div className="container">
      <nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span><span>Правила магазину</span></nav>
      <div className="legal-hero__layout">
        <div className="legal-hero__content"><span className="eyebrow">Юридична інформація</span><h1 id="legal-page-title">Правила магазину</h1>
          <p>Умови покупки, оплати, доставки, повернення та гарантії, а також як ми бережемо ваші дані. Усі документи — на одній сторінці.</p></div>
        <aside className="legal-hero__summary" aria-label="Коротко про документи"><span className="legal-hero__summary-label">Документів</span><strong>{legalDocuments.length}</strong><span>чинна редакція від {formatLegalDate(legalUpdated)}</span></aside>
      </div>
    </div></section>
    <LegalTabsProvider slugs={slugs}>
      <div className="legal-tabs" id="legal-tabs"><div className="container"><nav className="legal-tabs__list" role="tablist" aria-label="Документи">{legalDocuments.map((doc, i) => <LegalTab key={doc.slug} slug={doc.slug} index={i} label={doc.tab} />)}</nav></div></div>
      <section className="legal-document"><div className="container">
        {legalDocuments.map((doc, i) => <LegalPanel key={doc.slug} slug={doc.slug}><Document doc={doc} next={legalDocuments[(i + 1) % legalDocuments.length]} /></LegalPanel>)}
      </div></section>
    </LegalTabsProvider>
  </main></StorefrontShell>;
}
