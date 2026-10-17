import 'server-only';
import { cache } from 'react';
import { wordpressFetch } from './wordpress';

/** Seller details edited in WordPress → «Дані магазину» (mu-plugin babykangaroo-business), GET babykangaroo/v1/business. */
export type Business = {
  seller: { name: string; taxId: string; taxStatus: string; kved: string };
  address: { postalCode: string; region: string; city: string; street: string; full: string };
  residence: string;
  residenceSame: boolean;
  email: string;
  phone: string;
  hours: { days: string[]; opens: string; closes: string };
  instagram: string;
  returnDays: number;
  returnBranch: string;
  warrantyMonths: number;
  manufacturer: { name: string; address: string };
};

/** Null when WordPress is unreachable; callers leave the details out rather than show stale or invented ones. */
export const getBusiness = cache(async (): Promise<Business | null> => {
  try {
    return await wordpressFetch<Business>('/babykangaroo/v1/business');
  } catch {
    return null;
  }
});

const DAY_NAMES: Record<string, string> = { Monday: 'понеділок', Tuesday: 'вівторок', Wednesday: 'середа', Thursday: 'четвер', Friday: 'п’ятниця', Saturday: 'субота', Sunday: 'неділя' };
const DAY_SHORT: Record<string, string> = { Monday: 'Пн', Tuesday: 'Вт', Wednesday: 'Ср', Thursday: 'Чт', Friday: 'Пт', Saturday: 'Сб', Sunday: 'Нд' };
const WEEK = Object.keys(DAY_NAMES);

/** «понеділок–п’ятниця, 09:00–18:00»; a consecutive run of days is written as a range. */
export function workingHours(hours: Business['hours'], short = false): string {
  const names = short ? DAY_SHORT : DAY_NAMES;
  const days = WEEK.filter((day) => hours.days.includes(day));
  const consecutive = days.length > 2 && WEEK.indexOf(days[days.length - 1]) - WEEK.indexOf(days[0]) === days.length - 1;
  const label = consecutive ? `${names[days[0]]}–${names[days[days.length - 1]]}` : days.map((day) => names[day]).join(', ');
  return `${label}, ${hours.opens}–${hours.closes}`;
}

/** +380936089592 → +380 93 608 95 92 (other countries stay as entered). */
export function displayPhone(phone: string): string {
  const match = phone.match(/^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return match ? `+380 ${match[1]} ${match[2]} ${match[3]} ${match[4]}` : phone;
}
