'use client';
import { useEffect, useState, type RefObject } from 'react';
import type { ProductSummary } from '@/lib/homepage-types';
import { money } from '@/lib/homepage-types';
import { useCommerce } from '@/components/commerce/CommerceProvider';
import { PHONE_QUERY } from '@/components/storefront/MobileBottomNav';

/** Height of the bottom navigation plus this bar: the options count as visible only above both. */
const BOTTOM_CHROME = 140;

/**
 * Phones (≤ 600 px, item 6.3): a bar above the bottom navigation with the price and «Обрати варіант» while neither
 * the price block nor the purchase form is on screen. The button scrolls back to them and focuses the first option
 * still to choose. Hidden while the cart drawer is open; CSS also hides it under the cookie banner, open dialogs and
 * the catalogue menu.
 */
export default function ProductBuyBar({ product, price, options, selectedPrice, linkedPriceNotice }: { product: ProductSummary; price: RefObject<HTMLElement | null>; options: RefObject<HTMLElement | null>; selectedPrice: number | null; linkedPriceNotice: string | null }) {
  const { cartOpen } = useCommerce();
  const [onScreen, setOnScreen] = useState({ price: true, options: true });
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = matchMedia(PHONE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!phone) return;
    const targets = new Map<Element, 'price' | 'options'>();
    if (price.current) targets.set(price.current, 'price');
    if (options.current) targets.set(options.current, 'options');
    const observer = new IntersectionObserver((entries) => setOnScreen((current) => {
      const next = { ...current };
      for (const entry of entries) { const key = targets.get(entry.target); if (key) next[key] = entry.isIntersecting; }
      return next;
    }), { rootMargin: `0px 0px -${BOTTOM_CHROME}px 0px` });
    targets.forEach((_, element) => observer.observe(element));
    return () => observer.disconnect();
  }, [phone, price, options]);
  if (product.draft) return null;
  const visible = phone && !onScreen.price && !onScreen.options && !cartOpen;
  const hasOptions = product.variable;
  const displayPrice = selectedPrice ?? product.price;
  function choose() {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    price.current?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
    const form = options.current;
    const target = form?.querySelector<HTMLButtonElement>('.bk-purchase__field:not([data-filled]) .bk-select__trigger:not(:disabled)')
      ?? form?.querySelector<HTMLButtonElement>('.bk-purchase button[type="submit"]:not(:disabled)')
      ?? form?.querySelector<HTMLButtonElement>('.bk-select__trigger, button');
    target?.focus({ preventScroll: true });
  }
  return <section className={`product-buy-bar${visible ? ' is-visible' : ''}`} aria-label="Ціна та вибір варіанта">
    <p className="product-buy-bar__price">{linkedPriceNotice ? linkedPriceNotice : displayPrice === null ? 'Ціну уточнюємо' : <>{product.variable && selectedPrice === null && <span>від </span>}<strong>{money(displayPrice)}</strong></>}</p>
    <button type="button" className="button button-dark product-buy-bar__button" onClick={choose}>{hasOptions ? 'Обрати варіант' : 'До покупки'}</button>
  </section>;
}
