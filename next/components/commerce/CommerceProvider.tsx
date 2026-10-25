'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Cart, CartAction } from '@/lib/commerce-types';
import { visitSource } from '@/lib/tracking';
import { fetchWithRetry } from '@/lib/fetch-retry';
import CartDrawer from './CartDrawer';
import { useConsent } from '@/components/consent/ConsentProvider';
import { cartButton, useReturnFocus } from '@/lib/use-return-focus';
import { adAddToCart } from '@/lib/ads';
type Commerce = {
  cart: Cart | null; busy: boolean; cartReady: boolean; error: string; wishlistError: string;
  refresh: () => Promise<boolean>; mutate: (action: CartAction) => Promise<boolean>;
  cartOpen: boolean;
  /** Opens the cart drawer; focus returns to `opener` (default: the focused element) when it closes. */
  openCart: (opener?: Element | null) => void;
  /** Closes the drawer; pass false when the close navigates away, so focus is left to the new page. */
  closeCart: (restoreFocus?: boolean) => void;
  favorites: number[]; favoritesReady: boolean; toggleFavorite: (id: number) => void; clearFavorites: () => void;
  /** Signed in to the customer account (known once the account wishlist has loaded). */
  signedIn: boolean;
  /** Whether the account session is valid: null until the browser has asked (the header then trusts the server's cookie hint). */
  session: boolean | null;
};
const Context = createContext<Commerce | null>(null);
export function useCommerce() { const state = useContext(Context); if (!state) throw new Error('Commerce provider required'); return state; }
function savedIds(value: string | null): number[] {
  try { const ids = JSON.parse(value || '[]'); return Array.isArray(ids) ? [...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0))] as number[] : []; } catch { return []; }
}
export default function CommerceProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [pending, setPending] = useState(0);
  const [cartReady, setCartReady] = useState(false);
  const [error, setError] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [favoritesReady, setFavoritesReady] = useState(false);
  const [wishlistError, setWishlistError] = useState('');
  const functional = useConsent().choices.functional;
  const favoriteRef = useRef<number[]>([]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const cartRef = useRef<Cart | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  // Signed-in shoppers keep favourites in their account (WordPress), so they follow them to every device.
  const account = useRef(false);
  const [signedIn, setSignedIn] = useState(false);
  const [session, setSession] = useState<boolean | null>(null);
  // Focus returns to the control that opened the cart (or the cart button) after the drawer closes.
  const { remember: rememberCartOpener, skip: skipCartFocus } = useReturnFocus(cartOpen, cartButton);
  const openCart = useCallback((opener?: Element | null) => { rememberCartOpener(opener); setCartOpen(true); }, [rememberCartOpener]);
  const closeCart = useCallback((restoreFocus = true) => { if (!restoreFocus) skipCartFocus(); setCartOpen(false); }, [skipCartFocus]);
  const request = useCallback((action?: CartAction): Promise<boolean> => {
    setPending((value) => value + 1);
    const next = queue.current.catch(() => undefined).then(async () => {
      setError('');
      try {
        // An add-to-cart carries the tab's visit source, so the order can show where the shopper came from.
        const body = action?.action === 'add' ? { ...action, source: visitSource() ?? undefined } : action;
        const response = await fetchWithRetry('/api/cart', { method: action ? 'POST' : 'GET', headers: action ? { 'Content-Type':'application/json' } : {}, ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Не вдалося оновити кошик.');
        if (action?.action === 'add') adAddToCart(cartRef.current, data);
        cartRef.current = data; setCart(data); setCartReady(true);
        if (action) channel.current?.postMessage('cart-updated');
        return true;
      } catch (reason) { setError(reason instanceof Error ? reason.message : 'Не вдалося оновити кошик.'); setCartReady(true); return false; }
      finally { setPending((value) => value - 1); }
    });
    queue.current = next;
    return next;
  }, []);
  const refresh = useCallback(() => request(), [request]);
  useEffect(() => {
    setFavoritesReady(true);
    void refresh();
    if ('BroadcastChannel' in window) { channel.current = new BroadcastChannel('bk-commerce'); channel.current.onmessage = () => { void refresh(); }; }
    const focus = () => { void refresh(); };
    window.addEventListener('focus', focus);
    return () => { channel.current?.close(); channel.current = null; window.removeEventListener('focus', focus); };
  }, [refresh]);
  // The wishlist reaches localStorage only with functional consent; without it favorites live in memory for this page view.
  useEffect(() => {
    if (!functional) return;
    try {
      const merged = [...new Set([...savedIds(localStorage.getItem('bk-wishlist')), ...favoriteRef.current])];
      favoriteRef.current = merged; setFavorites(merged); setWishlistError('');
      localStorage.setItem('bk-wishlist', JSON.stringify(merged));
    } catch { setWishlistError('Браузер не дозволяє зберегти обране між відвідуваннями.'); }
    const storage = (event: StorageEvent) => { if (event.key === 'bk-wishlist' || event.key === null) { favoriteRef.current = savedIds(event.newValue); setFavorites(favoriteRef.current); } };
    window.addEventListener('storage', storage);
    return () => window.removeEventListener('storage', storage);
  }, [functional]);
  // On sign-in the browser's list merges into the account's; from then on every change is saved there.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch('/api/account/wishlist', { cache: 'no-store' });
        const data = await response.json();
        if (cancelled || !response.ok) return;
        setSession(data.signedIn === true);
        if (!data.signedIn) return;
        const merged = await fetch('/api/account/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: favoriteRef.current, merge: true }) }).then((reply) => reply.ok ? reply.json() : null);
        if (cancelled) return;
        account.current = true;
        setSignedIn(true);
        const ids = savedIds(JSON.stringify(merged?.ids ?? data.ids));
        favoriteRef.current = ids; setFavorites(ids); setWishlistError('');
        try { if (functional) localStorage.setItem('bk-wishlist', JSON.stringify(ids)); } catch { /* the account copy is enough */ }
      } catch { /* signed-out behaviour stays */ }
    })();
    return () => { cancelled = true; };
  }, []);
  function saveFavorites(ids: number[]) {
    favoriteRef.current = ids; setFavorites(ids);
    if (account.current) {
      void fetch('/api/account/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
        .then((reply) => setWishlistError(reply.ok ? '' : 'Не вдалося зберегти обране в кабінеті. Спробуйте ще раз.'))
        .catch(() => setWishlistError('Не вдалося зберегти обране в кабінеті. Спробуйте ще раз.'));
      try { if (functional) localStorage.setItem('bk-wishlist', JSON.stringify(ids)); } catch { /* the account copy is enough */ }
      return;
    }
    if (!functional) { setWishlistError('Обране збережено лише до закриття цієї сторінки. Щоб зберігати його між візитами, увімкніть функціональні cookie в «Налаштуваннях cookie» внизу сторінки.'); return; }
    try { localStorage.setItem('bk-wishlist', JSON.stringify(ids)); setWishlistError(''); } catch { setWishlistError('Обране збережено лише до закриття цієї сторінки.'); }
  }
  function toggleFavorite(id: number) { saveFavorites(favoriteRef.current.includes(id) ? favoriteRef.current.filter((value) => value !== id) : [...favoriteRef.current, id]); }
  return <Context.Provider value={{ cart, busy: pending > 0, cartReady, error, wishlistError, refresh, mutate: request, cartOpen, openCart, closeCart, favorites, favoritesReady, toggleFavorite, clearFavorites: () => saveFavorites([]), signedIn, session }}>
    {children}<CartDrawer />
  </Context.Provider>;
}
