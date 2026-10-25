import StorefrontShell from '@/components/storefront/StorefrontShell';
import { getIgLinks, igHref } from '@/lib/ig-links';
import { requireCatalog } from '@/lib/storefront-data';
import { responsive, SIZES } from '@/lib/image';
import { pageMetadata } from '@/lib/seo';

// Instagram bio page (owner request 2026-10-25): one tile per post, newest first, each opening its shop page with the
// post's utm_content. Plain <a> links on purpose: a full page load starts a new tagged arrival (lib/tracking.ts).
export const revalidate = 600;
export const metadata = pageMetadata({ title: 'BabyKangaroo в Instagram', description: 'Товари з наших публікацій в Instagram.', path: '/ig', noindex: true });

export default async function IgPage() {
  const [links, catalog] = await Promise.all([getIgLinks(), requireCatalog().catch(() => null)]);
  const imageFor = (path: string) => {
    const slug = path.match(/^\/product\/([^/?#]+)/)?.[1];
    return slug ? catalog?.products.find((item) => item.slug === slug || item.slug === decodeURIComponent(slug))?.image ?? '' : '';
  };
  return <StorefrontShell><main id="main" className="ig-page container">
    <header className="ig-page__head">
      <span className="eyebrow">З НАШОГО INSTAGRAM</span>
      <h1>Товари з публікацій</h1>
      <p>Натисніть на допис, щоб відкрити товар у магазині.</p>
    </header>
    {links.length ? <ul className="ig-grid">{links.map((link) => {
      const image = link.image || imageFor(link.path);
      return <li key={link.content}><a className="ig-tile" href={igHref(link)}>
        <span className="ig-tile__image">{image ? <img {...responsive(image, SIZES.category)} alt="" loading="lazy" /> : null}</span>
        <span className="ig-tile__title">{link.title}</span>
      </a></li>;
    })}</ul> : <p className="ig-page__empty"><a href="/catalog?utm_source=instagram&amp;utm_medium=social&amp;utm_campaign=ig-bio">Перейти до каталогу</a></p>}
  </main></StorefrontShell>;
}
