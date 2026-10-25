import type { ReactNode } from 'react';
import StorefrontShell from '@/components/storefront/StorefrontShell';
export default function CampaignShell({ page, children }: { page: string; children: ReactNode }) {
  return <div className="cp-page" data-cp-page={page}><StorefrontShell><main id="main" className="cp">{children}</main></StorefrontShell></div>;
}
