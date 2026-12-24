/**
 * Where a human visit came from, without storing anything about the person: referrer host, UTM tags, ad click IDs
 * and in-app browser markers are mapped to a source group and a source name. Shared by /api/visit and /api/cart.
 */
export const SOURCE_GROUPS = ['ai', 'search', 'social', 'messenger', 'shopping', 'ads', 'email', 'campaign', 'referral', 'direct'] as const;
export type SourceGroup = (typeof SOURCE_GROUPS)[number];
export type Device = 'mobile' | 'tablet' | 'desktop';
/** content: utm_content, the post, story or ad that carried the link (owner request 2026-10-25). */
export type VisitSource = { group: SourceGroup; source: string; campaign: string; content: string; landing: string; device: Device };

type Rule = [pattern: RegExp, source: string, group: SourceGroup];

// Referrer hosts (and utm_source values) → source. First match wins, so specific hosts come before broad ones.
const RULES: Rule[] = [
  [/(^|\.)(chatgpt\.com|chat\.openai\.com|openai\.com)$|^chatgpt(\.com)?$/, 'chatgpt', 'ai'],
  [/(^|\.)perplexity\.ai$|^perplexity(\.ai)?$/, 'perplexity', 'ai'],
  [/(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$|^gemini$/, 'gemini', 'ai'],
  [/(^|\.)copilot\.microsoft\.com$|^copilot(\.com)?$|(^|\.)copilot\.cloud\.microsoft$/, 'copilot', 'ai'],
  [/(^|\.)claude\.ai$|^claude(\.ai)?$/, 'claude', 'ai'],
  [/(^|\.)deepseek\.com$|^deepseek$/, 'deepseek', 'ai'],
  [/(^|\.)grok\.com$|(^|\.)x\.ai$|^grok$/, 'grok', 'ai'],
  [/(^|\.)meta\.ai$/, 'meta-ai', 'ai'],
  [/(^|\.)chat\.mistral\.ai$|^mistral$/, 'mistral', 'ai'],
  [/(^|\.)you\.com$|(^|\.)phind\.com$/, 'ai-other', 'ai'],
  [/(^|\.)google\.[a-z.]+$|^google$/, 'google', 'search'],
  [/(^|\.)bing\.com$|^bing$/, 'bing', 'search'],
  [/(^|\.)duckduckgo\.com$|^duckduckgo$/, 'duckduckgo', 'search'],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, 'yahoo', 'search'],
  [/(^|\.)ecosia\.org$/, 'ecosia', 'search'],
  [/(^|\.)search\.brave\.com$/, 'brave', 'search'],
  [/(^|\.)yandex\.[a-z.]+$|(^|\.)ya\.ru$/, 'yandex', 'search'],
  [/(^|\.)baidu\.com$/, 'baidu', 'search'],
  [/(^|\.)meta\.ua$/, 'meta-ua', 'search'],
  [/(^|\.)instagram\.com$|^(instagram|ig|insta)$/, 'instagram', 'social'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^(facebook|fb)$/, 'facebook', 'social'],
  [/(^|\.)threads\.(net|com)$|^threads$/, 'threads', 'social'],
  [/(^|\.)tiktok\.com$|^tiktok$/, 'tiktok', 'social'],
  [/(^|\.)(youtube\.com|youtu\.be)$|^youtube$/, 'youtube', 'social'],
  [/(^|\.)pinterest\.[a-z.]+$|(^|\.)pin\.it$|^pinterest$/, 'pinterest', 'social'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$|^(twitter|x)$/, 'x', 'social'],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$|^linkedin$/, 'linkedin', 'social'],
  [/(^|\.)reddit\.com$|^reddit$/, 'reddit', 'social'],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$|^(telegram|tg)$/, 'telegram', 'messenger'],
  [/(^|\.)viber\.com$|^viber$/, 'viber', 'messenger'],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^whatsapp$/, 'whatsapp', 'messenger'],
  [/(^|\.)hotline\.ua$|^hotline$/, 'hotline', 'shopping'],
  [/(^|\.)prom\.ua$|^prom$/, 'prom', 'shopping'],
  [/(^|\.)rozetka\.com\.ua$|^rozetka$/, 'rozetka', 'shopping'],
  [/(^|\.)olx\.ua$|^olx$/, 'olx', 'shopping'],
  [/(^|\.)(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|ukr\.net|i\.ua)$|^(email|newsletter|mailchimp)$/, 'email', 'email'],
];

// Payment pages and our own hosts send shoppers back; those returns are not new visits.
const INTERNAL = /(^|\.)(babykangaroo\.shop|kangaroo\.local|hutko\.org|monobank\.ua|mono\.bank|liqpay\.ua|privatbank\.ua)$/;

const clean = (value: string | null | undefined, max: number) => (value ?? '').toLowerCase().trim().replace(/[^a-z0-9а-яіїєґ ._-]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, max);

function ruleFor(value: string): Rule | undefined {
  return value ? RULES.find(([pattern]) => pattern.test(value)) : undefined;
}

export function deviceOf(agent: string): Device {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(agent)) return 'tablet';
  return /Mobi|iPhone|iPod|Android|Windows Phone/i.test(agent) ? 'mobile' : 'desktop';
}

/** First nonblank marker, consistently used for classification and tagged-arrival identity. */
export function nonBlankMarker(params: URLSearchParams, key: string): string | null {
  return params.getAll(key).map((value) => value.trim()).find(Boolean) ?? null;
}

/** A missing or blank Google auto-tag is not an attributed arrival. */
export function hasShoppingClickTag(params: URLSearchParams): boolean {
  return nonBlankMarker(params, 'srsltid') !== null;
}

/** null when the visit is internal (our own pages or a payment return), so it is not counted as a new arrival. */
export function classifySource(input: { referrer: string; url: string; agent: string }): VisitSource | null {
  let landing: URL;
  try { landing = new URL(input.url); } catch { return null; }
  let referrerHost = '';
  try { referrerHost = input.referrer ? new URL(input.referrer).hostname.toLowerCase().replace(/^www\.|^m\.|^l\.|^lm\.|^out\./, '') : ''; } catch {}
  const params = landing.searchParams;
  const device = deviceOf(input.agent);
  const campaign = clean(nonBlankMarker(params, 'utm_campaign'), 60);
  const base = { landing: landing.pathname.slice(0, 190) || '/', device, content: clean(nonBlankMarker(params, 'utm_content'), 60) };
  const utmSource = clean(nonBlankMarker(params, 'utm_source'), 40);
  const medium = clean(nonBlankMarker(params, 'utm_medium'), 30);

  if (utmSource) {
    const rule = ruleFor(utmSource);
    const paid = /^(cpc|ppc|paid|paid[-_ ]?social|ads?|display|banner|retargeting)$/.test(medium);
    const group: SourceGroup = paid ? 'ads' : medium === 'email' ? 'email' : rule ? rule[2] : 'campaign';
    return { ...base, group, source: rule ? rule[1] : utmSource, campaign };
  }
  if (['gclid', 'gbraid', 'wbraid'].some((key) => nonBlankMarker(params, key) !== null)) return { ...base, group: 'ads', source: 'google-ads', campaign };
  // Google auto-tagging can also appear in traditional search. Keep the legacy storage
  // group/source for compatibility; the marker alone does not verify a Shopping surface.
  if (hasShoppingClickTag(params)) return { ...base, group: 'shopping', source: 'google-shopping', campaign };
  if (/\bInstagram\b/.test(input.agent)) return { ...base, group: 'social', source: 'instagram', campaign };
  if (/FBAN|FBAV|FB_IAB/.test(input.agent)) return { ...base, group: 'social', source: 'facebook', campaign };
  if (/musical_ly|TikTok|BytedanceWebview/i.test(input.agent)) return { ...base, group: 'social', source: 'tiktok', campaign };
  if (nonBlankMarker(params, 'fbclid') !== null) return { ...base, group: 'social', source: referrerHost.includes('instagram') ? 'instagram' : 'facebook', campaign };
  if (!referrerHost) return { ...base, group: 'direct', source: 'direct', campaign };
  if (INTERNAL.test(referrerHost) || referrerHost === landing.hostname) return null;
  const rule = ruleFor(referrerHost);
  return rule ? { ...base, group: rule[2], source: rule[1], campaign } : { ...base, group: 'referral', source: clean(referrerHost, 40), campaign };
}

/** A stored source sent back by the browser (sessionStorage) with an add-to-cart, accepted only in this exact shape. */
export function validSource(value: unknown): VisitSource | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof item[key] === 'string' ? (item[key] as string).slice(0, max) : '');
  const group = text('group', 20) as SourceGroup;
  const device = text('device', 10) as Device;
  if (!SOURCE_GROUPS.includes(group) || !['mobile', 'tablet', 'desktop'].includes(device)) return null;
  const source = clean(text('source', 40), 40);
  const landing = text('landing', 190);
  if (!source || !landing.startsWith('/')) return null;
  return { group, source, campaign: clean(text('campaign', 60), 60), content: clean(text('content', 60), 60), landing, device };
}
