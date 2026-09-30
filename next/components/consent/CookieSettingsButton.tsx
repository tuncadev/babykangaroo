'use client';
import { useConsent } from './ConsentProvider';

export default function CookieSettingsButton() {
  const { openPreferences } = useConsent();
  return <button className="footer-cookie-settings" type="button" onClick={openPreferences}>Налаштування cookie</button>;
}
