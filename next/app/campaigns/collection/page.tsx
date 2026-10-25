import { Suspense } from 'react';
import CampaignShell from '@/components/campaign/CampaignShell';
import CampaignCollection from '@/components/campaign/CampaignCollection';
import { Categories, Faq, Guide, Help, Proof } from '@/components/campaign/CampaignSections';
import { getCampaignData } from '@/lib/campaigns-server';
import { pageMetadata } from '@/lib/seo';
export const metadata = pageMetadata({title:'Знайдіть меблі для дитячої',description:'Порівняйте моделі Viorina Deko, ціни та комплектації.',path:'/campaigns/collection',noindex:true});
export default async function Page() {
  const {items,settings,business} = await getCampaignData();
  return <CampaignShell page="collection">{settings ? <><Suspense fallback={<p className="container" role="status">Завантажуємо добірку…</p>}><CampaignCollection items={items} settings={settings} proof={<Proof business={business} />} /></Suspense><Guide /><Categories items={items} settings={settings} /><Faq business={business} /><Help business={business} /></> : <p role="status">Завантажуємо добірки…</p>}</CampaignShell>;
}
