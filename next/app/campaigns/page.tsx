import Link from 'next/link';
import CampaignShell from '@/components/campaign/CampaignShell';
import CampaignShelf from '@/components/campaign/CampaignShelf';
import { Categories, Help, Proof } from '@/components/campaign/CampaignSections';
import Icon from '@/components/storefront/Icon';
import { getCampaignData } from '@/lib/campaigns-server';
import { campaignHref, collectionHref, familyImage, mixedItems } from '@/lib/campaigns';
import { responsive } from '@/lib/image';
import { money } from '@/lib/homepage-types';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({ title:'Маленька кімната. Великі мрії.',description:'Ліжка-машинки, меблі для дитячої та рішення для кімнати від Viorina Deko.',path:'/campaigns',noindex:true });
export default async function Page() {
  const {items,settings,business} = await getCampaignData();
  if (!settings) return <CampaignShell page="home"><p role="status">Завантажуємо добірки…</p></CampaignShell>;
  const featured = items.find(item => item.product.slug === settings.featuredSlug) ?? items.find(item => item.family === 'cars') ?? items[0];
  const stories = [
    {key:'cars',style:'car',eyebrow:'01 · МРІЯ НА КОЛЕСАХ',title:'«Хочу ліжко-машинку!»',intro:'SPACE, ELIT та PREMIUM. Порівняйте розміри, дизайн і комплектації.',cta:'Обрати машинку',href:collectionHref('cars')},
    {key:'beds',style:'bed',eyebrow:'02 · ВЛАСНИЙ ЗАТИШНИЙ КУТОЧОК',title:'Для сну. І ще п’яти хвилин казки.',intro:'Ліжка з ящиками для речей, які завжди мають бути поруч.',cta:'Дивитися ліжка',href:collectionHref('beds')},
    {key:'rooms',style:'room',eyebrow:'03 · БІЛЬШЕ МІСЦЯ ДЛЯ ДИТИНСТВА',title:'Коли кімната одна, а задумів багато.',intro:'Ліжко, висувний стіл і зберігання в одній композиції.',cta:'Роздивитися рішення',href:'/campaigns/room'},
  ];
  return <CampaignShell page="home"><section className="cp-home-hero"><div className="container cp-home-hero__grid"><div className="cp-home-hero__copy"><span className="cp-kicker">{settings.heroEyebrow}</span><h1>{settings.heroTitle}<br /><em>{settings.heroAccent}</em></h1><p className="cp-multiline">{settings.heroLead}</p><Link className="button button-primary" href={collectionHref('cars')}>Знайти своє ліжко <Icon name="arrow-right" /></Link><Link className="cp-underlink" href="/campaigns/room">А може, цілу кімнату? <Icon name="arrow-up-right" /></Link></div>{featured && <Link className="cp-home-feature" href={campaignHref(featured)}><div className="cp-home-feature__top"><span>ЗНАЙОМТЕСЬ, {featured.product.name}</span><span>VIORINA DEKO</span></div><img {...responsive(featured.product.image,'(max-width: 800px) 90vw, 50vw')} alt={featured.product.imageAlt || featured.product.name} width="1000" height="700" fetchPriority="high" /><div className="cp-home-feature__bottom"><div><b>Для великих дитячих мрій.</b><span>{featured.measure}{featured.mattress ? ' · матрац у комплекті' : ''}</span></div><strong>{featured.product.price === null ? 'Ціну уточнюємо' : `від ${money(featured.product.price)}`}<Icon name="arrow-up-right" /></strong></div></Link>}</div></section><Proof business={business} />
    <section id="choose" className="cp-section container"><div className="cp-heading"><div><span className="cp-kicker">З ЧОГО ПОЧНЕМО?</span><h2>Для кожної маленької історії.</h2></div><p>Оберіть те, що зараз потрібно вашій дитячій.</p></div><div className="cp-story-grid">{stories.map(story => {
      const family = settings.families[story.key], item = family && familyImage(items,story.key,family);
      return item ? <Link key={story.key} className={`cp-story cp-story--${story.style}`} href={story.href}><div className="cp-story__text"><span className="cp-kicker">{story.eyebrow}</span><h3>{story.title}</h3><p>{story.intro}</p></div><img {...responsive(item.product.image,'(max-width: 800px) 90vw, 32vw')} alt={item.product.imageAlt || item.product.name} width="620" height="440" loading="lazy" /><span className="cp-story__link">{story.cta}<Icon name="arrow-right" /></span></Link> : null;
    })}</div></section><Categories items={items} settings={settings} /><CampaignShelf eyebrow="ВІД МРІЇ — ДО КОНКРЕТНОЇ МОДЕЛІ" title="Придивіться ближче." intro="Різні форми, кольори й можливості. Зберігайте те, що сподобалося, або відкривайте модель, щоб обрати комплектацію." items={mixedItems(items,Object.keys(settings.families).filter(key => key !== 'all'),2)} href={collectionHref()} linkText="До всіх меблів" />
    <section className="cp-editorial"><div className="container cp-editorial__inner"><span className="cp-editorial__number">Не лише<br /><em>гарне фото.</em></span><div><span className="cp-kicker">ОБИРАТИ МЕБЛІ МОЖНА СПОКІЙНО</span><h2>Спочатку розмір.<br />Потім — улюблений колір.</h2><p>У добірці можна порівняти моделі. На сторінці ліжка — обрати точний варіант і побачити його ціну. Без здогадок, що входить у комплект.</p><Link className="cp-underlink" href={collectionHref('cars')+'#selection'}>Порівняти ліжка <Icon name="arrow-right" /></Link></div></div></section><Help business={business} /></CampaignShell>;
}
