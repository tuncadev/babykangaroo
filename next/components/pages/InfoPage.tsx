import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import { pageMetadata } from '@/lib/seo';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, faqSchema } from '@/lib/schema';
import pages from '@/lib/content/info.json';
import { displayPhone, getBusiness } from '@/lib/business';
export type InfoSlug = keyof typeof pages;
export function infoMetadata(slug: InfoSlug) { return pageMetadata({ title: `${pages[slug].title} — BabyKangaroo`, description: pages[slug].intro, path: `/${slug}` }); }
export default async function InfoPage({ slug }: { slug: InfoSlug }) {
  const page = pages[slug];
  const business = slug === 'contacts' ? await getBusiness() : null;
  const schema = [
    breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: page.title, path: `/${slug}` }]),
    ...(slug === 'faq' ? [faqSchema(page.sections.map((section) => ({ question: section.title, answer: section.paragraphs.join(' ') })))] : []),
  ];
  return <StorefrontShell><JsonLd data={schema} /><main id="main"><section className="info-hero"><div className="container"><nav className="breadcrumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span>/</span><span>{page.eyebrow}</span></nav><span className="eyebrow">{page.eyebrow}</span><h1>{page.title}</h1><p>{page.intro}</p></div></section>
    <section className="info-document section container"><aside className="info-document__nav" aria-label="На цій сторінці"><span className="eyebrow">На цій сторінці</span>{page.sections.map((section, i) => <a key={section.title} href={`#info-${i + 1}`}>{String(i + 1).padStart(2, '0')} {section.title}</a>)}</aside><article className="info-document__content">{page.sections.map((section, i) => <section key={section.title} id={`info-${i + 1}`} className="info-section" aria-labelledby={`info-title-${i + 1}`}><span className="info-section__number">{String(i + 1).padStart(2, '0')}</span><div><h2 id={`info-title-${i + 1}`}>{section.title}</h2>{section.paragraphs.map((p) => <p key={p}>{p}</p>)}</div></section>)}
    {business && <div className="contact-card"><a href={`tel:${business.phone}`}>{displayPhone(business.phone)}<small>Телефон</small></a><a href={`mailto:${business.email}`}>{business.email}<small>Електронна пошта</small></a><Link href="/legal#seller-contacts">Продавець і контакти</Link></div>}
    {slug === 'payment-info' && <Link className="text-link" href="/legal#payment-delivery">Оплата і доставка →</Link>}
    {slug === 'delivery-and-returns' && <Link className="text-link" href="/legal#returns-exchanges">Умови обміну та повернення →</Link>}
    </article></section></main></StorefrontShell>;
}
