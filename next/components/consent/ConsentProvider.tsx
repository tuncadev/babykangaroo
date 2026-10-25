'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { CONSENT_COOKIE, CONSENT_MAX_AGE, DEFAULT_CONSENT, parseConsent, serializeConsent, type ConsentChoices } from '@/lib/consent';

type ConsentContextValue = { choices: ConsentChoices; decided: boolean; openPreferences: () => void };
const ConsentContext = createContext<ConsentContextValue | null>(null);
// Optional browser storage removed when functional consent is withdrawn.
const OPTIONAL_STORAGE_KEYS = ['bk-wishlist'];
const CATEGORIES = [
  { key: 'functional', title: 'Функціональні', text: 'Обране, яке зберігається у вашому браузері між візитами.' },
  { key: 'analytics', title: 'Аналітичні', text: 'Google Analytics через Google Tag Manager: статистика відвідувань і покупок.' },
  { key: 'marketing', title: 'Маркетингові', text: 'Google Ads і Meta (Facebook, Instagram): вимірювання покупок з реклами та показ оголошень.' },
] as const;

function readCookie(): string | undefined {
  return document.cookie.split('; ').find((item) => item.startsWith(`${CONSENT_COOKIE}=`))?.slice(CONSENT_COOKIE.length + 1);
}

export default function ConsentProvider({ children }: { children: ReactNode }) {
  const [choices, setChoices] = useState<ConsentChoices>(DEFAULT_CONSENT);
  const [decided, setDecided] = useState(true); // avoids a banner flash before the cookie is read
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [draft, setDraft] = useState<ConsentChoices>(DEFAULT_CONSENT);
  const dialogRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const record = parseConsent(readCookie());
      setChoices(record ?? DEFAULT_CONSENT); setDraft(record ?? DEFAULT_CONSENT); setDecided(Boolean(record));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!preferencesOpen) return;
    dialogRef.current?.querySelector<HTMLElement>('button, input')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreferencesOpen(false);
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, input:not([disabled]), a')];
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); opener.current?.focus(); };
  }, [preferencesOpen]);

  const save = useCallback((next: ConsentChoices) => {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${CONSENT_COOKIE}=${serializeConsent(next)}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
    if (!next.functional) { try { OPTIONAL_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key)); } catch { /* storage unavailable */ } }
    setChoices(next); setDraft(next); setDecided(true); setPreferencesOpen(false);
    window.dispatchEvent(new CustomEvent('bk:consent', { detail: next }));
  }, []);
  const openPreferences = useCallback(() => { opener.current = document.activeElement as HTMLElement | null; setDraft(choices); setPreferencesOpen(true); }, [choices]);
  const rejectOptional = () => save(DEFAULT_CONSENT);

  return <ConsentContext.Provider value={{ choices, decided, openPreferences }}>
    {children}
    {!decided && <section className="consent-banner" aria-labelledby="consent-banner-title" aria-live="polite">
      <div><strong id="consent-banner-title">Ми поважаємо вашу приватність</strong><p>Необхідні cookie забезпечують роботу магазину; інші — лише з вашої згоди. <Link href="/legal#cookies-policy">Докладніше</Link></p></div>
      <div className="consent-banner__actions">
        <button type="button" onClick={() => save({ necessary: true, functional: true, analytics: true, marketing: true })}>Прийняти всі</button>
        <button type="button" onClick={rejectOptional}>Відхилити необов’язкові</button>
        <button type="button" onClick={openPreferences}>Налаштувати</button>
      </div>
    </section>}
    {preferencesOpen && <div className="consent-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreferencesOpen(false); }}>
      <div className="consent-dialog" role="dialog" aria-modal="true" aria-labelledby="consent-title" ref={dialogRef}>
        <button className="consent-dialog__close" type="button" onClick={() => setPreferencesOpen(false)} aria-label="Закрити">×</button>
        <h2 id="consent-title">Налаштування cookie</h2>
        <p>Оберіть необов’язкові категорії. Необхідні cookie завжди активні.</p>
        <label><span><strong>Необхідні</strong><small>Кошик, безпека та збереження вибору.</small></span><input type="checkbox" checked disabled /></label>
        {CATEGORIES.map(({ key, title, text }) => <label key={key}><span><strong>{title}</strong><small>{text}</small></span>
          <input type="checkbox" checked={draft[key]} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.checked }))} /></label>)}
        <div className="consent-dialog__actions"><button type="button" onClick={() => save(draft)}>Зберегти вибір</button><button type="button" onClick={rejectOptional}>Відхилити необов’язкові</button></div>
      </div>
    </div>}
  </ConsentContext.Provider>;
}

export function useConsent(): ConsentContextValue {
  const context = useContext(ConsentContext);
  if (!context) throw new Error('useConsent must be used within ConsentProvider');
  return context;
}
