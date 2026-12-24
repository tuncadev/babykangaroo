'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ProductSummary } from '@/lib/homepage-types';
import type { ProductOptions, ProductStockStatus } from '@/lib/commerce-types';
import { fetchWithRetry } from '@/lib/fetch-retry';
import { linkedVariantChoice, purchaseChoice, retainsLinkedId, type LinkedVerificationIssue } from '@/lib/linked-variant';
import { variantGalleryUpdate } from '@/lib/variant-images';
import { useCommerce } from './CommerceProvider';
import Select from '@/components/storefront/Select';
import Icon from '@/components/storefront/Icon';
export default function PurchaseForm({ product, onAdded, onImage, onVariantMedia, onPrice, initialVariantId, onVariantInteraction, onLinkedVariantPrice }: { product: ProductSummary; onAdded: () => void; onImage: (url: string) => void; onVariantMedia?: (urls: string[]) => void; onPrice?: (price: number | null) => void; initialVariantId?: number; onVariantInteraction?: () => void; onLinkedVariantPrice?: (price: number | null, stockStatus?: ProductStockStatus | null, attributes?: string[], issue?: LinkedVerificationIssue) => void }) {
  const { mutate, busy, error: cartError, openCart } = useCommerce();
  const [data, setData] = useState<ProductOptions | null>(null);
  const [selection, setSelection] = useState<Record<string,string>>({});
  const [selectionStarted, setSelectionStarted] = useState(false);
  const rowMediaShown = useRef(false);
  const [linkedId, setLinkedId] = useState<number | null>(null);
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
    setData(null); setSelection({}); setLinkedId(null); setError(''); setQuantity(1);
    fetchWithRetry(`/api/products/${product.id}/options`, { signal: controller.signal, cache:'no-store' }).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result as ProductOptions; }).then((result) => {
      if (controller.signal.aborted) return;
      const linked = initialVariantId === undefined ? null : linkedVariantChoice(result, product.id, initialVariantId);
      if (initialVariantId !== undefined) {
        const liveChoice = linked?.variation;
        if (!liveChoice || liveChoice.price === null) {
          onLinkedVariantPrice?.(null);
          setError('Цей варіант більше недоступний. Відкрийте сторінку товару, щоб обрати інший.');
          return;
        }
        onLinkedVariantPrice?.(liveChoice.price, liveChoice.stockStatus, linked?.labels);
      }
      setData(result);
      const onlyChoices = Object.fromEntries(result.attributes.filter((attribute) => attribute.options.length === 1).map((attribute) => [attribute.key, attribute.options[0].value]));
      setLinkedId(linked?.variation.id ?? null);
      setSelection({ ...onlyChoices, ...(linked?.choices ?? {}) });
    }).catch((reason) => {
      if (controller.signal.aborted) return;
      if (initialVariantId !== undefined) onLinkedVariantPrice?.(null, null, [], 'unverified');
      setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити варіанти.');
    });
    return () => controller.abort();
  }, [product.id, product.draft, attempt, initialVariantId, onVariantInteraction, onLinkedVariantPrice]);
  const complete = !!data && data.attributes.every((attribute) => !!selection[attribute.key]);
  const choice = useMemo(() => purchaseChoice(data, selection, linkedId), [data, linkedId, selection]);
  useEffect(() => { if (choice) setQuantity(Math.max(1, choice.minQuantity)); }, [choice]);
  useEffect(() => {
    if (product.variable && onVariantMedia) {
      if (choice) rowMediaShown.current = true;
      const update = variantGalleryUpdate(choice, {
        engaged: selectionStarted || rowMediaShown.current,
        exact: initialVariantId !== undefined,
        failed: !!error || (data !== null && initialVariantId !== undefined),
      });
      if (update !== null) onVariantMedia(update);
    } else if (choice?.image) onImage(choice.image);
  }, [choice, data, product.variable, initialVariantId, onImage, onVariantMedia, error, selectionStarted]);
  // Keep only add-ons still offered for the selected variation.
  useEffect(() => { setAddons((current) => current.filter((id) => choice?.addons?.some((addon) => addon.id === id))); }, [choice]);
  const offered = choice?.addons ?? [];
  const unitPrice = choice?.price == null ? null : choice.price + offered.filter((addon) => addons.includes(addon.id)).reduce((sum, addon) => sum + addon.price, 0);
  useEffect(() => { if (data) onPrice?.(unitPrice); }, [data, unitPrice, onPrice]);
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
    {data.attributes.map((attribute) => <div className={`bk-purchase__field${hint && !selection[attribute.key] ? ` bk-purchase__field--hint-${hint % 2}` : ''}`} data-filled={selection[attribute.key] ? '' : undefined} key={attribute.key}><span>{attribute.label}</span><Select label={attribute.label} value={selection[attribute.key] || ''} disabled={busy} onChange={(value) => { if ((selection[attribute.key] || '') === value) return; const next = { ...selection, [attribute.key]: value }; setSelectionStarted(true); onVariantInteraction?.(); if (linkedId !== null && !retainsLinkedId(data, linkedId, next)) setLinkedId(null); setSelection(next); setHint(value && data.attributes.some((other) => !next[other.key]) ? hint + 1 : 0); }} options={[{ value: '', label: 'Оберіть варіант' }, ...attribute.options.map((option) => {
      const possible = data.variations.some((variation) => (!variation.attributes[attribute.key] || variation.attributes[attribute.key] === option.value) && data.attributes.every((other) => other.key === attribute.key || !selection[other.key] || !variation.attributes[other.key] || variation.attributes[other.key] === selection[other.key]));
      return { value: option.value, label: `${option.label}${possible ? '' : ' — немає поєднання'}`, disabled: !possible };
    })]} /></div>)}
    {data.attributes.length > 0 && <button type="button" className="bk-purchase__reset" onClick={() => { setSelectionStarted(true); onVariantInteraction?.(); setLinkedId(null); setSelection({}); }}>Скинути параметри</button>}
    {complete && choice && offered.length > 0 && <fieldset className="bk-purchase__addons" disabled={busy}><legend>Додаткові опції</legend>{offered.map((addon) => <label key={addon.id} className="bk-purchase__addon"><input type="checkbox" checked={addons.includes(addon.id)} onChange={(event) => setAddons(event.target.checked ? [...addons, addon.id] : addons.filter((id) => id !== addon.id))} /><span>{addon.label}</span><strong>+{money(addon.price)}</strong></label>)}</fieldset>}
    <div className="bk-purchase__price" aria-live="polite">{!complete ? 'Оберіть параметри, щоб побачити точну ціну.' : !choice ? 'Такого поєднання немає.' : unitPrice === null ? 'Ціну цього варіанта уточнюємо.' : money(unitPrice)}</div>
    {complete && choice && !choice.purchasable && choice.price !== null && <p className="purchase-notice">Цей варіант зараз недоступний для замовлення.</p>}
    <label><span>Кількість</span><input type="number" min={choice?.minQuantity || 1} max={max} step="1" value={quantity} required disabled={!choice?.purchasable || busy} onChange={(event) => setQuantity(Number(event.target.value))} /></label>
    {cartError && <p className="commerce-error" role="alert">{cartError}</p>}
    <button className="button button-dark" disabled={!choice?.purchasable || !complete || busy || !Number.isInteger(quantity) || quantity < (choice?.minQuantity || 1) || quantity > max} type="submit">{busy ? 'Оновлюємо кошик…' : 'Додати до кошика'}<Icon name="shopping-bag" /></button>
  </form>;
}
