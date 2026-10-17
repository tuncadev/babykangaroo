import type { ReactNode } from 'react';
import { getStorefrontData } from '@/lib/storefront-data';
import Storefront from './Storefront';
import Header from '@/components/home/Header';
import Footer from '@/components/home/Footer';
import MobileBottomNav from './MobileBottomNav';
export default async function StorefrontShell({ children }: { children: ReactNode }) {
  const data = await getStorefrontData();
  return <Storefront products={data.summaries} categories={data.categories}>
    {data.preview && <aside className="preview-banner"><span>Попередній перегляд · містить неопубліковані товари</span><form action="/api/preview/exit" method="post"><button type="submit">Вийти з перегляду</button></form></aside>}
    <a className="skip-link" href="#main">Перейти до вмісту</a><Header c={data.copy} categories={data.categories} />{children}<Footer c={data.copy} categories={data.categories} /><MobileBottomNav />
  </Storefront>;
}
