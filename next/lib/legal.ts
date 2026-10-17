import content from './content/legal.json';
import { siteOrigin } from './site';
import { displayPhone, workingHours, type Business } from './business';

/** Legal documents shown together on /legal (one page, document tabs; owner decision 2026-10-17). */
export type LegalBlock =
  | { type: 'p' | 'h3'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'seller' }
  | { type: 'manufacturer' };
export type LegalSection = { id: string; title: string; blocks: LegalBlock[] };
export type LegalDocument = { slug: string; tab: string; title: string; lead: string; sections: LegalSection[] };
export type LegalTokens = Record<string, string>;

export const legalDocuments = content.documents as LegalDocument[];
export const legalUpdated = content.updated;
export const legalPath = (slug: string) => `/legal#${slug}`;

/** Business facts the JSON writes as {token}; they come from WordPress → «Дані магазину». */
export function legalTokens(business: Business): LegalTokens {
  return {
    seller: business.seller.name,
    taxId: business.seller.taxId,
    address: business.address.full,
    email: business.email,
    phone: displayPhone(business.phone),
    hours: workingHours(business.hours),
    site: siteOrigin().replace(/^https?:\/\//, ''),
    returnDays: String(business.returnDays),
    warrantyMonths: String(business.warrantyMonths),
    returnBranch: business.returnBranch ? `у відділення № ${business.returnBranch} в Одесі` : 'за адресою, яку ми надішлемо',
    manufacturer: business.manufacturer.name,
  };
}

export function legalText(text: string, tokens: LegalTokens): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => tokens[key] ?? match);
}

/** Seller identification required on the site by the e-commerce law (ст. 7). */
export function sellerDetails(business: Business): [string, string][] {
  return [
    ['Продавець', business.seller.name],
    ['РНОКПП', business.seller.taxId],
    [business.residenceSame ? 'Місце реєстрації та фактичного проживання' : 'Місце реєстрації', business.address.full],
    ...(business.residenceSame ? [] : [['Місце фактичного проживання', business.residence] as [string, string]]),
    ['Оподаткування', business.seller.taxStatus],
    ...(business.seller.kved ? [['КВЕД', business.seller.kved] as [string, string]] : []),
    ['Електронна пошта', business.email],
    ['Телефон', displayPhone(business.phone)],
  ];
}

/** Manufacturer details (ЗПП ст. 15): name, and the address once entered. */
export function manufacturerDetails(business: Business): [string, string][] {
  return [
    ['Виробник', business.manufacturer.name],
    ['Адреса', business.manufacturer.address || 'надаємо на запит'],
  ];
}

export function formatLegalDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}.${month}.${year}`;
}
