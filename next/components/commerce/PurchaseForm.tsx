'use client';
import { useEffect, useMemo, useState } from 'react';
import type { ProductSummary } from '@/lib/homepage-types';
import type { ProductOptions } from '@/lib/commerce-types';
import { fetchWithRetry } from '@/lib/fetch-retry';
import { useCommerce } from './CommerceProvider';
import Select from '@/components/storefront/Select';
import Icon from '@/components/storefront/Icon';
/**
 * Options of the variation a link names with ?v=<variation id> (the variant offers' URLs in the product's structured
 * data, lib/schema.ts). Read in the browser after the options load, so the cached page stays the same for every URL.
 */
function linkedChoices(options: ProductOptions): Record<string, string> {
  const id = Number(new URLSearchParams(window.location.search).get('v'));
  const variation = id ? options.variations.find((item) => item.id === id) : undefined;
  if (!variation) return {};
  return Object.fromEntries(options.attributes.flatMap((attribute) => {
    const value = variation.attributes[attribute.key];
    return value && attribute.options.some((option) => option.value === value) ? [[attribute.key, value]] : [];
  }));
}

export default function PurchaseForm({ product, onAdded, onImage, onPrice }: { product: ProductSummary; onAdded: () => void; onImage: (url: string) => void; onPrice?: (price: number | null) => void }) {
  const { mutate, busy, error: cartError, openCart } = useCommerce();
  const [data, setData] = useState<ProductOptions | null>(null);
  const [selection, setSelection] = useState<Record<string,string>>({});
  const [quantity, setQuantity] = useState(1);
  const [addons, setAddons] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Pulse the fields still empty after a choice: the photo and price change only once every option is chosen.
  const [hint, setHint] = useState(0);
  useEffect(() => { if (!hint) return; const timer = setTimeout(() => setHint(0), 1600); return () => clearTimeout(timer); }, [hint]);
  useEffect(() => {
    if (product.draft) return;
    const controller = new AbortController();
    setData(null); setSelection({}); setError(''); setQuantity(1);
    fetchWithRetry(`/api/products/${product.id}/options`, { signal: controller.signal, cache:'no-store' }).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result as ProductOptions; }).then((result) => {
      setData(result);
      const onlyChoices = Object.fromEntries(result.attributes.filter((attribute) => attribute.options.length === 1).map((attribute) => [attribute.key, attribute.options[0].value]));
      setSelection({ ...onlyChoices, ...linkedChoices(result) });
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити варіанти.'); });
    return () => controller.abort();
  }, [product.id, product.draft, attempt]);
  const complete = !!data && data.attributes.every((attribute) => !!selection[attribute.key]);
  const choice = useMemo(() => complete ? data?.variations.find((variation) => data.attributes.every((attribute) => !variation.attributes[attribute.key] || variation.attributes[attribute.key] === selection[attribute.key])) : undefined, [complete, data, selection]);
  useEffect(() => { if (choice) { setQuantity(Math.max(1, choice.minQuantity)); if (choice.image) onImage(choice.image); } }, [choice, onImage]);
  // Keep only add-ons still offered for the selected variation.
  useEffect(() => { setAddons((current) => current.filter((id) => choice?.addons?.some((addon) => addon.id === id))); }, [choice]);
  const offered = choice?.addons ?? [];
  const unitPrice = choice?.price == null ? null : choice.price + offered.filter((addon) => addons.includes(addon.id)).reduce((sum, addon) => sum + addon.price, 0);
  useEffect(() => { onPrice?.(unitPrice); }, [unitPrice, onPrice]);
  if (product.draft) return <p className="purchase-notice">Це чернетка. Товар ще не доступний для замовлення.</p>;
  if (error) return <div className="commerce-error" role="alert"><p>{error}</p><button onClick={() => setAttempt(attempt + 1)}>Спробувати ще раз</button></div>;
  if (!data) return <p role="status">Завантажуємо варіанти…</p>;
  const max = choice?.maxQuantity && choice.maxQuantity > 0 ? choice.maxQuantity : 9999;
  const money = (value: number) => new Intl.NumberFormat('uk-UA', { style: 'currency', currency: data.currency, maximumFractionDigits: 0 }).format(value);
  return <form className="bk-purchase" onSubmit={async (event) => {
    event.preventDefault();
    if (!choice?.purchasable || !complete || busy || !Number.isInteger(quantity) || quantity < choice.minQuantity || quantity > max) return;
    const variation = data.attributes.map((attribute) => ({ attribute: attribute.name, value: selection[attribute.key] }));
    // The button is disabled while the cart updates, so remember it now: the drawer returns focus to it on close.
    const opener = (event.nativeEvent as SubmitEvent).submitter ?? document.activeElement;
    if (await mutate({ action:'add', id:choice.id, quantity, variation, addons })) { onAdded(); openCart(opener); }
  }}>
    {data.attributes.map((attribute) => <div className={`bk-purchase__field${hint && !selection[attribute.key] ? ` bk-purchase__field--hint-${hint % 2}` : ''}`} data-filled={selection[attribute.key] ? '' : undefined} key={attribute.key}><span>{attribute.label}</span><Select label={attribute.label} value={selection[attribute.key] || ''} disabled={busy} onChange={(value) => { const next = { ...selection, [attribute.key]: value }; setSelection(next); setHint(value && data.attributes.some((other) => !next[other.key]) ? hint + 1 : 0); }} options={[{ value: '', label: 'Оберіть варіант' }, ...attribute.options.map((option) => {
      const possible = data.variations.some((variation) => (!variation.attributes[attribute.key] || variation.attributes[attribute.key] === option.value) && data.attributes.every((other) => other.key === attribute.key || !selection[other.key] || !variation.attributes[other.key] || variation.attributes[other.key] === selection[other.key]));
      return { value: option.value, label: `${option.label}${possible ? '' : ' — немає поєднання'}`, disabled: !possible };
    })]} /></div>)}
    {data.attributes.length > 0 && <button type="button" className="bk-purchase__reset" onClick={() => setSelection({})}>Скинути параметри</button>}
    {complete && choice && offered.length > 0 && <fieldset className="bk-purchase__addons" disabled={busy}><legend>Додаткові опції</legend>{offered.map((addon) => <label key={addon.id} className="bk-purchase__addon"><input type="checkbox" checked={addons.includes(addon.id)} onChange={(event) => setAddons(event.target.checked ? [...addons, addon.id] : addons.filter((id) => id !== addon.id))} /><span>{addon.label}</span><strong>+{money(addon.price)}</strong></label>)}</fieldset>}
    <div className="bk-purchase__price" aria-live="polite">{!complete ? 'Оберіть параметри, щоб побачити точну ціну.' : !choice ? 'Такого поєднання немає.' : unitPrice === null ? 'Ціну цього варіанта уточнюємо.' : money(unitPrice)}</div>
    {complete && choice && !choice.purchasable && choice.price !== null && <p className="purchase-notice">Цей варіант зараз недоступний для замовлення.</p>}
    <label><span>Кількість</span><input type="number" min={choice?.minQuantity || 1} max={max} step="1" value={quantity} required disabled={!choice?.purchasable || busy} onChange={(event) => setQuantity(Number(event.target.value))} /></label>
    {cartError && <p className="commerce-error" role="alert">{cartError}</p>}
    <button className="button button-dark" disabled={!choice?.purchasable || !complete || busy || !Number.isInteger(quantity) || quantity < (choice?.minQuantity || 1) || quantity > max} type="submit">{busy ? 'Оновлюємо кошик…' : 'Додати до кошика'}<Icon name="shopping-bag" /></button>
  </form>;
}
