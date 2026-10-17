import CommerceProvider from '@/components/commerce/CommerceProvider';
import ConsentProvider from '@/components/consent/ConsentProvider';
import ImageGuard from '@/components/storefront/ImageGuard';
import LiveHeartbeat from '@/components/analytics/LiveHeartbeat';
import { previewToken } from '@/lib/storefront-data';
import { isBuildPhase } from '@/lib/build-phase';
import type { Metadata, Viewport } from "next";
import "./globals.css";
import { indexingAllowed } from "@/lib/indexing";
import { site, siteOrigin } from "@/lib/site";
import JsonLd from "@/components/seo/JsonLd";
import { siteSchema } from "@/lib/schema";
import { getBusiness } from "@/lib/business";

// Storefront pages are static and regenerated at most once a minute (ISR); account, checkout and legal pages opt out.
export const revalidate = 60;

// Browser bar colour of the «Світанок» header.
export const viewport: Viewport = { themeColor: "#eaf5fc" };

export async function generateMetadata(): Promise<Metadata> {
  const preview = !!(await previewToken());
  return {
  metadataBase: new URL(siteOrigin()),
  applicationName: site.name,
  title: "BabyKangaroo — магазин дитячих меблів",
  description: "Дитячі меблі Viorina Deko від BabyKangaroo.",
  openGraph: { type: "website", siteName: site.name, locale: site.locale, images: ["/opengraph-image.jpg"] },
  twitter: { card: "summary_large_image" },
  // Previews never, and the whole shop not until indexing is switched on (lib/indexing.ts).
  ...(preview || !indexingAllowed() ? { robots: { index: false, follow: false } } : {}),
  ...(isBuildPhase() ? { other: { 'bk-build': 'shell' } } : {}),
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const business = await getBusiness();
  return (
    <html lang="uk">
      <body><JsonLd data={siteSchema(business)} /><ImageGuard /><LiveHeartbeat /><ConsentProvider><CommerceProvider>{children}</CommerceProvider></ConsentProvider></body>
    </html>
  );
}
