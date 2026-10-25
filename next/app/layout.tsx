import CommerceProvider from '@/components/commerce/CommerceProvider';
import ConsentProvider from '@/components/consent/ConsentProvider';
import ImageGuard from '@/components/storefront/ImageGuard';
import LiveHeartbeat from '@/components/analytics/LiveHeartbeat';
import AdTags from '@/components/analytics/AdTags';
import { previewToken } from '@/lib/storefront-data';
import { isBuildPhase } from '@/lib/build-phase';
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { indexingAllowed } from "@/lib/indexing";
import { site, siteOrigin } from "@/lib/site";
import JsonLd from "@/components/seo/JsonLd";
import { siteSchema } from "@/lib/schema";
import { getBusiness } from "@/lib/business";
import { DEFAULT_SHARE_IMAGE } from "@/lib/seo";

// Storefront pages are static (ISR), regenerated when WordPress reports a catalog change (/api/revalidate) and
// otherwise at most every 10 minutes (CATALOG_REVALIDATE in lib/wordpress.ts; must stay a literal here).
// Account, checkout and legal pages opt out.
export const revalidate = 600;

// Browser bar colour of the «Світанок» header.
export const viewport: Viewport = { themeColor: "#eaf5fc" };

export async function generateMetadata(): Promise<Metadata> {
  const preview = !!(await previewToken());
  return {
  metadataBase: new URL(siteOrigin()),
  applicationName: site.name,
  title: "BabyKangaroo — магазин дитячих меблів",
  description: "Дитячі меблі Viorina Deko від BabyKangaroo.",
  openGraph: { type: "website", siteName: site.name, locale: site.locale, images: [DEFAULT_SHARE_IMAGE] },
  twitter: { card: "summary_large_image", images: [DEFAULT_SHARE_IMAGE] },
  // Previews never, and the whole shop not until indexing is switched on (lib/indexing.ts); then index and follow,
  // with large image previews and full snippets for Google.
  robots: preview || !indexingAllowed() ? { index: false, follow: false }
    : { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  ...(isBuildPhase() ? { other: { 'bk-build': 'shell' } } : {}),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const business = await getBusiness();
  return (
    <html lang="uk">
      <body><JsonLd data={siteSchema(business)} /><ImageGuard /><LiveHeartbeat /><ConsentProvider><AdTags /><CommerceProvider>{children}</CommerceProvider></ConsentProvider></body>
    </html>
  );
}
