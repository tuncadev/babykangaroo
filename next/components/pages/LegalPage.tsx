import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import { pageMetadata } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema } from '@/lib/schema';
import documents from '@/lib/content/legal.json';
export type LegalSlug = keyof typeof documents;
type Block = { type: string; text?: string; items?: string[] };
export function legalMetadata(slug: LegalSlug) { return pageMetadata({ title: `${documents[slug].title} — BabyKangaroo`, description: `${documents[slug].title} інтернет-магазину дитячих меблів BabyKangaroo.`, path: `/${slug}` }); }
export default function LegalPage({ slug }: { slug: LegalSlug }) {
  const doc = documents[slug];
  return <StorefrontShell><JsonLd data={breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: doc.title, path: `/${slug}` }])} /><main id="main"><section className="legal-hero"><div className="container"><nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span><span>{doc.title}</span></nav><span className="eyebrow">ЮРИДИЧНА ІНФОРМАЦІЯ</span><h1 id="legal-page-title">{doc.title}</h1><p>Інформація BabyKangaroo українською мовою.</p></div></section>
    <section className="legal-document section container" id="legal-document"><aside className="legal-document__sidebar"><div className="legal-document__sidebar-inner"><span className="eyebrow">У цьому документі</span><nav aria-label="Розділи документа">{doc.sections.map((section, i) => <a key={section.id} href={`#${section.id}`}>{String(i + 1).padStart(2, '0')} {section.title}</a>)}</nav></div></aside>
      <article className="legal-document__content" aria-labelledby="legal-page-title"><header className="legal-document__meta"><span>BabyKangaroo</span><p>{doc.title}</p><dl>{doc.metadata.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl></header>{doc.sections.map((section, i) => <section className="legal-section" id={section.id} key={section.id} aria-labelledby={`${section.id}-title`}><header><span>{String(i + 1).padStart(2, '0')}</span><h2 id={`${section.id}-title`}>{section.title}</h2></header><div className="legal-section__body">{section.blocks.map((block: Block, n) => block.type === 'list' ? <ul key={n}>{block.items?.map((item, j) => <li key={j}>{item}</li>)}</ul> : block.type === 'subheading' ? <h3 key={n}>{block.text}</h3> : <p key={n}>{block.text}</p>)}</div></section>)}<footer className="legal-document__end"><span>Кінець документа</span><a href="#legal-document">До змісту ↑</a></footer></article>
    </section></main></StorefrontShell>;
}
