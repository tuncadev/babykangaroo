import Link from 'next/link';
import Icon from '@/components/storefront/Icon';
import CookieSettingsButton from '@/components/consent/CookieSettingsButton';
import type { Copy, Category } from '@/lib/homepage-types';
import { legalDocuments, legalPath } from '@/lib/legal';
const information = [['about', 'Про BabyKangaroo'], ['faq', 'Поширені питання'], ['delivery-and-returns', 'Доставка та повернення'], ['payment-info', 'Оплата'], ['contacts', 'Контакти']];
export default function Footer({ c, categories }: { c: Copy; categories: Category[] }) {
  return <footer className="site-footer"><h2 className="sr-only">Інформація про магазин</h2><div className="container footer-main"><div><Link href="/" className="brand"><div>{c['footer.1']}<span>{c['footer.2']}</span></div><span className="sublogo">{c['footer.3']}</span></Link><p>{c['footer.4']}</p></div><div className="footer-links"><div><h3>{c['footer.5']}</h3>{categories.map((category) => <Link key={category.id} href={category.url}>{category.name}</Link>)}<Link href="/catalog">Усі меблі</Link></div><div><h3>Познайомимось?</h3>{information.map(([slug, label]) => <Link key={slug} href={`/${slug}`}>{label}</Link>)}<Link href="/wishlist">Ваше обране</Link></div><div><h3>Документи</h3>{legalDocuments.map((doc) => <Link key={doc.slug} href={legalPath(doc.slug)}>{doc.tab}</Link>)}<CookieSettingsButton /></div></div><a className="back-top" href="#" aria-label="Повернутися на початок"><Icon name="arrow-up" /></a></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} BabyKangaroo</span><span>{c['footer.15']}<Icon name="heart" /></span><span>{c['footer.16']}</span></div></footer>;
}
