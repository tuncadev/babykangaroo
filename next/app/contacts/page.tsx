import Link from 'next/link';
import StorefrontShell from '@/components/storefront/StorefrontShell';
import JsonLd from '@/components/seo/JsonLd';
import ContactCenter from '@/components/contact/ContactCenter';
import type { ShopContacts } from '@/components/contact/ContactForm';
import { breadcrumbSchema } from '@/lib/schema';
import { pageMetadata } from '@/lib/seo';
import { displayPhone, getBusiness, workingHours } from '@/lib/business';

export const metadata = pageMetadata({
  title: 'Звʼяжіться з нами — BabyKangaroo',
  description: 'Питання про товар, замовлення, доставку Новою поштою, повернення чи співпрацю — оберіть тему, і форма підкаже, що вказати.',
  path: '/contacts',
});

/** «Зв'яжіться з нами» (approved html/src/contact-4.html «Центр підтримки»); contacts come live from «Дані магазину». */
export default async function ContactsPage() {
  const business = await getBusiness();
  const contacts: ShopContacts | null = business ? { phone: displayPhone(business.phone), phoneHref: `tel:${business.phone}`, email: business.email, hours: workingHours(business.hours, true) } : null;
  return <StorefrontShell>
    <JsonLd data={[breadcrumbSchema([{ name: 'Головна', path: '/' }, { name: 'Звʼяжіться з нами', path: '/contacts' }])]} />
    <main id="main">
      <section className="cv4" data-contact>
        <div className="container">
          <div className="cf-hero">
            <nav className="cf-crumbs" aria-label="Навігаційний ланцюжок"><Link href="/">Головна</Link><span aria-hidden="true">/</span><span aria-current="page">Звʼяжіться з нами</span></nav>
            <h1>Центр підтримки</h1>
            <p>Оберіть тему ліворуч. Праворуч — відповіді, які часто допомагають без листування.</p>
          </div>
          <ContactCenter contacts={contacts} />
        </div>
      </section>
    </main>
  </StorefrontShell>;
}
