import content from './content/legal.json';
import { site, siteOrigin } from './site';

/** Legal documents shown together on /legal (one page, document tabs; owner decision 2026-10-17). */
export type LegalBlock =
  | { type: 'p' | 'h3'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'seller' };
export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };
export type LegalDocument = { slug: string; tab: string; title: string; lead: string; sections: LegalSection[] };

export const legalDocuments = content.documents as LegalDocument[];
export const legalUpdated = content.updated;
export const legalPath = (slug: string) => `/legal#${slug}`;

/** Facts shared by all documents; the JSON writes them as {token}. */
const tokens: Record<string, string> = {
  seller: site.seller.name,
  taxId: site.seller.taxId,
  address: site.seller.address,
  email: site.email,
  phone: site.phoneDisplay,
  site: siteOrigin().replace(/^https?:\/\//, ''),
  returnDays: String(site.returnDays),
  warrantyMonths: String(site.warrantyMonths),
  returnBranch: site.returnBranch ? `у відділення № ${site.returnBranch} в Одесі` : 'за адресою, яку ми надішлемо',
};

export function legalText(text: string): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => tokens[key] ?? match);
}

/** Seller identification required on the site by the e-commerce law (ст. 7). */
export const sellerDetails: [string, string][] = [
  ['Продавець', site.seller.name],
  ['РНОКПП', site.seller.taxId],
  ['Місце реєстрації та фактичного проживання', site.seller.address],
  ['Оподаткування', site.seller.taxStatus],
  ['КВЕД', site.seller.kved],
  ['Електронна пошта', site.email],
  ['Телефон', site.phoneDisplay],
];

export function formatLegalDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}
