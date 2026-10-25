import Link from 'next/link';
import CampaignShell from '@/components/campaign/CampaignShell';
import CampaignShelf from '@/components/campaign/CampaignShelf';
import RoomExperience from '@/components/campaign/RoomExperience';
import { Faq,Help,Proof } from '@/components/campaign/CampaignSections';
import Icon from '@/components/storefront/Icon';
import { getCampaignData } from '@/lib/campaigns-server';
import { mixedItems,collectionHref,type CampaignItem } from '@/lib/campaigns';
import { money } from '@/lib/homepage-types';
import { responsive } from '@/lib/image';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title:'Місце для снів, справ і дитинства',description:'Ліжка-кімнати й меблі Viorina Deko. Оберіть корпус, фасади та меблі для своєї дитячої.',path:'/campaigns/room',noindex:true});
export default async function Page() {
  const {items,settings,business} = await getCampaignData();
  if (!settings) return <CampaignShell page="room"><p role="status">Завантажуємо рішення для кімнати…</p></CampaignShell>;
  const configured = [settings.roomWhiteSlug,settings.roomOakSlug].map(slug=>items.find(item=>item.product.slug===slug && item.family==='rooms')).filter((item): item is CampaignItem=>!!item);
  const bases = configured.length ? [...new Map(configured.map(item=>[item.product.id,item])).values()] : items.filter(item=>item.family==='rooms').slice(0,2);
  const room = bases[0];
  if (!room) return <CampaignShell page="room"><section className="cp-section container"><h1>Рішення для кімнати</h1><p>Зараз у цій добірці немає моделей. Перегляньте інші меблі для дитячої.</p><Link className="button button-dark" href={collectionHref()}>До добірок</Link></section><Help business={business} /></CampaignShell>;
  return <CampaignShell page="room"><section className="cp-room-hero container"><div className="cp-room-hero__copy"><nav className="cp-breadcrumb" aria-label="Ви тут"><Link href="/campaigns">Для дитячої</Link><span>/</span><span>Рішення для кімнати</span></nav><span className="cp-kicker">{room.product.name} · VIORINA DEKO</span><h1 className="cp-multiline">{settings.roomTitle}<br /><em>{settings.roomAccent}</em></h1><p>{settings.roomLead}</p><div className="cp-room-price"><strong>{room.product.price===null ? 'Ціну уточнюємо' : `від ${money(room.product.price)}`}</strong><span>{room.product.name}</span></div><a className="button button-primary" href="#room-choice">Обрати своє поєднання <Icon name="arrow-right" /></a></div><figure className="cp-room-scene"><img {...responsive(room.product.image,'(max-width: 800px) 90vw, 55vw')} alt={room.product.imageAlt || room.product.name} width="1024" height="687" fetchPriority="high" /><figcaption>{room.product.name}</figcaption></figure></section><Proof business={business} />
    <section className="cp-section container"><div className="cp-heading"><div><span className="cp-kicker">ОДНА КОМПОЗИЦІЯ. РІЗНІ СЦЕНАРІЇ.</span><h2>Кімната змінюється разом із днем.</h2></div></div><div className="cp-room-points"><article><span className="cp-step">01</span><h3>Відпочивати</h3><p>{room.measure}. Для читання перед сном і власних маленьких ритуалів.</p></article><article><span className="cp-step">02</span><h3>Займатися своїм</h3><p>Оберіть комплектацію з місцем для навчання, малювання й улюблених занять.</p></article><article><span className="cp-step">03</span><h3>Залишати простір</h3><p>Перед покупкою врахуйте місце для столу, відкривання дверцят і проходу біля меблів.</p></article></div></section>
    <RoomExperience bases={bases}><CampaignShelf eyebrow="КІМНАТА МОЖЕ ПОЧАТИСЯ ПО-РІЗНОМУ" title="Ще більше способів облаштуватися." intro="Готова композиція чи окреме ліжко? Порівняйте BED-ROOM з іншими моделями й оберіть основу своєї кімнати." items={items.filter(item=>['rooms','beds'].includes(item.family))} href={collectionHref('rooms')} linkText="Усі ліжка-кімнати" /><CampaignShelf eyebrow="ЗБИРАЄМО КІМНАТУ ДАЛІ" title="Для навчання, речей і відпочинку." intro="Письмові столи, шафи, комоди та крісла продаються окремо. Перед поєднанням перевірте габарити, відтінки та комплектацію кожної моделі." items={mixedItems(items,['desks','storage','chairs'])} href={collectionHref()} linkText="Обрати інші меблі" /></RoomExperience><Faq business={business} /><Help business={business} /></CampaignShell>;
}
