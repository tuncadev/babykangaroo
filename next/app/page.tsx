import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { getHomepage } from '@/lib/homepage';
import { PREVIEW_COOKIE, validPreview } from '@/lib/preview';
import { homepageCatalog, type Product } from '@/lib/homepage-types';
import Storefront from '@/components/storefront/Storefront';
import Header from '@/components/home/Header';
import Footer from '@/components/home/Footer';
import MobileBottomNav from '@/components/storefront/MobileBottomNav';
import HeroSlider from '@/components/home/HeroSlider';
import Panorama from '@/components/home/Panorama';
import Scrapbook from '@/components/home/Scrapbook';
import Collage from '@/components/home/Collage';
import Night from '@/components/home/Night';
import Spotlight from '@/components/home/Spotlight';
import ValuesStrip from '@/components/home/ValuesStrip';
import Categories from '@/components/home/Categories';
import Collection from '@/components/home/Collection';
import Story from '@/components/home/Story';
import Manufacturer from '@/components/home/Manufacturer';
import ClosingNote from '@/components/home/ClosingNote';
import { Fan, Editorial } from '@/components/home/Showcases';

export async function generateMetadata(): Promise<Metadata> {
  const preview = validPreview((await cookies()).get(PREVIEW_COOKIE)?.value);
  return pageMetadata({ title: 'BabyKangaroo — тут живе дитинство', description: 'BabyKangaroo — магазин дитячих меблів Viorina Deko: ліжка й ліжка-машинки, письмові столи, крісла, шафи, комоди та матраци. Доставка Новою поштою по Україні.', path: '/', noindex: preview });
}
function choose(products: Product[], ids: number[] | undefined, count: number) {
  if (ids?.length) return ids.map((id) => products.find((product) => product.id === id)).filter((product): product is Product => !!product).slice(0, count);
  const preferred = [/малятко/i, /sofia|софія|софия/i, /brooklyn|бруклін|бруклин/i, /bed.room.*5/i];
  const selected = preferred.map((pattern) => products.find((product) => pattern.test(product.name))).filter((product): product is Product => !!product);
  return [...new Map([...selected, ...products].map((product) => [product.id, product])).values()].slice(0, count);
}
export default async function Home() {
  const token = (await cookies()).get(PREVIEW_COOKIE)?.value;
  const preview = validPreview(token);
  const { copy: c, products, categories, selections, unavailable } = await getHomepage(preview ? token : undefined);
  const home = homepageCatalog(products, categories, selections.collection ?? []);
  return <Storefront products={products} categories={categories}>
    {preview && <aside className="preview-banner"><span>Попередній перегляд · містить неопубліковані товари</span><form action="/api/preview/exit" method="post"><button type="submit">Вийти з перегляду</button></form></aside>}
    <a className="skip-link" href="#main">Перейти до вмісту</a><Header c={c} categories={categories} />
    <main id="main">
      <HeroSlider labels={['panorama','scrapbook','collage','night','spotlight'].map((id) => c[`slide.${id}`])} slides={[<Panorama key="panorama" c={c} />, <Scrapbook key="scrapbook" c={c} />, <Collage key="collage" c={c} />, <Night key="night" c={c} />, <Spotlight key="spotlight" c={c} />]} />
      <ValuesStrip c={c} /><Categories c={c} categories={home.cards} /><Collection c={c} selected={home.grid} unavailable={unavailable} tabs={home.tabs} />
      <Fan c={c} products={choose(home.products, selections.fan, 4)} /><Story c={c} /><Editorial c={c} products={choose(home.products, selections.editorial, 2)} /><Manufacturer c={c} /><ClosingNote c={c} />
    </main><Footer c={c} categories={categories} /><MobileBottomNav />
  </Storefront>;
}
