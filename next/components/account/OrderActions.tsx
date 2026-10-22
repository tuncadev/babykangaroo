'use client';
import { useEffect, useState } from 'react';
import Icon from '@/components/storefront/Icon';
import { useCommerce } from '@/components/commerce/CommerceProvider';

/** A short message in the shared .toast style, hidden after a few seconds. */
export function useToast() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 3200);
    return () => clearTimeout(timer);
  }, [message]);
  return [<div key="toast" className={`toast${message ? ' visible' : ''}`} role="status" aria-live="polite">{message}</div>, setMessage] as const;
}

/** Copies the Nova Poshta waybill number (ТТН). */
export function CopyTtn({ ttn }: { ttn: string }) {
  const [toast, show] = useToast();
  async function copy() {
    try { await navigator.clipboard.writeText(ttn); show(`ТТН ${ttn} скопійовано`); } catch { show(`ТТН: ${ttn}`); }
  }
  return <><button className="order-ttn" type="button" onClick={copy} aria-label={`Скопіювати номер ТТН ${ttn}`}><Icon name="truck" /><span>ТТН <b>{ttn}</b></span><Icon name="copy" /></button>{toast}</>;
}

/** «Повторити»: the same products, variations and add-ons back into the cart at today's prices. */
export function ReorderButton({ number, variant }: { number: string; variant: 'card' | 'detail' }) {
  const { refresh, openCart } = useCommerce();
  const [busy, setBusy] = useState(false);
  const [toast, show] = useToast();
  async function reorder() {
    setBusy(true);
    try {
      const response = await fetch('/api/account/orders/reorder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Не вдалося додати товари до кошика.');
      await refresh();
      if (data.added) openCart();
      const notes = [
        data.added ? 'Товари замовлення додано до кошика.' : '',
        data.needsChoice?.length ? `Оберіть варіант на сторінці товару: ${data.needsChoice.join(', ')}.` : '',
        data.skipped?.length ? `Зараз недоступно: ${data.skipped.join(', ')}.` : '',
      ].filter(Boolean);
      show(notes.join(' ') || 'Немає товарів, які можна додати.');
    } catch (error) {
      show(error instanceof Error ? error.message : 'Не вдалося додати товари до кошика.');
    } finally {
      setBusy(false);
    }
  }
  return <>{variant === 'card'
    ? <button className="order-action" type="button" onClick={reorder} disabled={busy}><Icon name="rotate-ccw" /> Повторити</button>
    : <button className="button button-dark" type="button" onClick={reorder} disabled={busy}>Повторити замовлення <Icon name="rotate-ccw" /></button>}{toast}</>;
}
