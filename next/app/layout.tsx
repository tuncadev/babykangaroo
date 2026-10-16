import CommerceProvider from '@/components/commerce/CommerceProvider';
import ConsentProvider from '@/components/consent/ConsentProvider';
import ImageGuard from '@/components/storefront/ImageGuard';
import LiveHeartbeat from '@/components/analytics/LiveHeartbeat';
import { cookies } from 'next/headers';
import { PREVIEW_COOKIE, validPreview } from '@/lib/preview';
import type { Metadata, Viewport } from "next";
import "./globals.css";

// Browser bar colour of the «Світанок» header.
export const viewport: Viewport = { themeColor: "#eaf5fc" };

export async function generateMetadata(): Promise<Metadata> {
  const preview = validPreview((await cookies()).get(PREVIEW_COOKIE)?.value);
  return {
  title: "BabyKangaroo — магазин дитячих меблів",
  description: "Дитячі меблі Viorina Deko від BabyKangaroo.",
  ...(preview ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uk">
      <body><ImageGuard /><LiveHeartbeat /><ConsentProvider><CommerceProvider>{children}</CommerceProvider></ConsentProvider></body>
    </html>
  );
}
