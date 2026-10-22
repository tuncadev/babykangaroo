import { useCallback, useEffect, useRef } from 'react';

function focusable(element: HTMLElement | null | undefined): element is HTMLElement {
  return !!element && element.isConnected && !(element as HTMLButtonElement).disabled
    && !element.closest('dialog:not([open]), [inert], [hidden]') && element.getClientRects().length > 0;
}

/**
 * Returns focus to the control that opened a dialog once it closes (WCAG 2.4.3). The native <dialog> loses its
 * restore target when the opener was disabled meanwhile (busy add-to-cart) or the dialog opens from an effect, so
 * `remember()` records the opener when the dialog is asked to open and the hook focuses it again after closing,
 * or `fallback()` when the opener is gone. `skip()` before a close that navigates away leaves focus to the new page.
 */
export function useReturnFocus(open: boolean, fallback?: () => HTMLElement | null | undefined) {
  const opener = useRef<HTMLElement | null>(null);
  const restore = useRef(true);
  const wasOpen = useRef(false);
  const fallbackRef = useRef(fallback);
  useEffect(() => { fallbackRef.current = fallback; });
  const remember = useCallback((element?: Element | null) => {
    const target = element ?? document.activeElement;
    opener.current = target instanceof HTMLElement && target !== document.body ? target : null;
    restore.current = true;
  }, []);
  const skip = useCallback(() => { restore.current = false; }, []);
  const current = useCallback(() => opener.current, []);
  useEffect(() => {
    if (open) { if (!wasOpen.current && !opener.current) remember(); wasOpen.current = true; return; }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const target = opener.current;
    opener.current = null;
    if (!restore.current) { restore.current = true; return; }
    const frame = requestAnimationFrame(() => {
      // Leave focus alone when it already sits somewhere meaningful (the browser restored it, or another dialog took it).
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body && focusable(active)) return;
      const next = focusable(target) ? target : fallbackRef.current?.();
      if (focusable(next)) next.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open, remember]);
  return { remember, skip, current };
}

/** The visible header or bottom-bar cart button, where focus goes when the cart's opener is gone. */
export function cartButton() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-cart-button]')).find(focusable) ?? null;
}
