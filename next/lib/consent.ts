export const CONSENT_COOKIE = 'bk_consent';
export const CONSENT_VERSION = 1;
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;

export type ConsentChoices = { necessary: true; functional: boolean; analytics: boolean; marketing: boolean };
export type ConsentRecord = ConsentChoices & { version: number; updatedAt: string };

export const DEFAULT_CONSENT: ConsentChoices = { necessary: true, functional: false, analytics: false, marketing: false };

export function parseConsent(value: string | undefined): ConsentRecord | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(value)) as Partial<ConsentRecord>;
    if (parsed.version !== CONSENT_VERSION || parsed.necessary !== true || typeof parsed.functional !== 'boolean'
      || typeof parsed.analytics !== 'boolean' || typeof parsed.marketing !== 'boolean' || typeof parsed.updatedAt !== 'string') return null;
    return parsed as ConsentRecord;
  } catch { return null; }
}

export function serializeConsent(choices: ConsentChoices): string {
  const record: ConsentRecord = { version: CONSENT_VERSION, ...choices, necessary: true, updatedAt: new Date().toISOString() };
  return encodeURIComponent(JSON.stringify(record));
}
