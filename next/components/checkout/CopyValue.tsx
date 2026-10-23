'use client';
import Icon from '@/components/storefront/Icon';
import { useToast } from '@/components/account/OrderActions';

/** Copies one bank detail (IBAN, ЄДРПОУ, purpose) for pasting into a banking app. */
export default function CopyValue({ label, value }: { label: string; value: string }) {
  const [toast, show] = useToast();
  async function copy() {
    try { await navigator.clipboard.writeText(value); show(`${label} скопійовано`); } catch { show(`${label}: ${value}`); }
  }
  return <><button className="bank-details-copy" type="button" onClick={copy} aria-label={`Скопіювати: ${label}`}><Icon name="copy" /></button>{toast}</>;
}
