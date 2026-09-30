'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/homepage-types';
import type { ProductOptions } from '@/lib/commerce-types';
import { useCommerce } from './CommerceProvider';
import Select from '@/components/storefront/Select';
import Icon from '@/components/storefront/Icon';
export default function PurchaseForm({ product, onAdded, onImage }: { product: Product; onAdded: () => void; onImage: (url: string) => void }) {
  const { mutate, busy, error: cartError, openCart } = useCommerce();
  const [data, setData] = useState<ProductOptions | null>(null);
  const [selection, setSelection] = useState<Record<string,string>>({});
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (product.draft) return;
    const controller = new AbortController();
    setData(null); setSelection({}); setError(''); setQuantity(1);
    fetch(`/api/products/${product.id}/options`, { signal: controller.signal, cache:'no-store' }).then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result as ProductOptions; }).then((result) => {
      setData(result);
      const onlyChoices = Object.fromEntries(result.attributes.filter((attribute) => attribute.options.length === 1).map((attribute) => [attribute.key, attribute.options[0].value]));
      setSelection(onlyChoices);
    }).catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити варіанти.'); });
    return () => controller.abort();
  }, [product.id, product.draft, attempt]);
  const complete = !!data && data.attributes.every((attribute) => !!selection[attribute.key]);
  const choice = useMemo(() => complete ? data?.variations.find((variation) => data.attributes.every((attribute) => !variation.attributes[attribute.key] || variation.attributes[attribute.key] === selection[attribute.key])) : undefined, [complete, data, selection]);
  useEffect(() => { if (choice) { setQuantity(Math.max(1, choice.minQuantity)); if (choice.image) onImage(choice.image); } }, [choice, onImage]);
  if (product.draft) return <p className="purchase-notice">Це чернетка. Товар ще не доступний для замовлення.</p>;
  if (error) return <div className="commerce-error" role="alert"><p>{error}</p><button onClick={() => setAttempt(attempt + 1)}>Спробувати ще раз</button></div>;
  if (!data) return <p role="status">Завантажуємо варіанти…</p>;
  const max = choice?.maxQuantity && choice.maxQuantity > 0 ? choice.maxQuantity : 9999;
  return <form className="bk-purchase" onSubmit={async (event) => {
    event.preventDefault();
    if (!choice?.purchasable || !complete || busy || !Number.isInteger(quantity) || quantity < choice.minQuantity || quantity > max) return;
    const variation = data.attributes.map((attribute) => ({ attribute: attribute.name, value: selection[attribute.key] }));
    if (await mutate({ action:'add', id:choice.id, quantity, variation })) { onAdded(); openCart(); }
  }}>
    {data.attributes.map((attribute) => <div className="bk-purchase__field" key={attribute.key}><span>{attribute.label}</span><Select label={attribute.label} value={selection[attribute.key] || ''} disabled={busy} onChange={(value) => setSelection({ ...selection, [attribute.key]: value })} options={[{ value: '', label: 'Оберіть варіант' }, ...attribute.options.map((option) => {
      const possible = data.variations.some((variation) => (!variation.attributes[attribute.key] || variation.attributes[attribute.key] === option.value) && data.attributes.every((other) => other.key === attribute.key || !selection[other.key] || !variation.attributes[other.key] || variation.attributes[other.key] === selection[other.key]));
      return { value: option.value, label: `${option.label}${possible ? '' : ' — немає поєднання'}`, disabled: !possible };
    })]} /></div>)}
    {data.attributes.length > 0 && <button type="button" className="bk-purchase__reset" onClick={() => setSelection({})}>Скинути параметри</button>}
    <div className="bk-purchase__price" aria-live="polite">{!complete ? 'Оберіть параметри, щоб побачити точну ціну.' : !choice ? 'Такого поєднання немає.' : choice.price === null ? 'Ціну цього варіанта уточнюємо.' : new Intl.NumberFormat('uk-UA',{style:'currency',currency:data.currency}).format(choice.price)}</div>
    {complete && choice && !choice.purchasable && choice.price !== null && <p className="purchase-notice">Цей варіант зараз недоступний для замовлення.</p>}
    <label><span>Кількість</span><input type="number" min={choice?.minQuantity || 1} max={max} step="1" value={quantity} required disabled={!choice?.purchasable || busy} onChange={(event) => setQuantity(Number(event.target.value))} /></label>
    {cartError && <p className="commerce-error" role="alert">{cartError}</p>}
    <button className="button button-dark" disabled={!choice?.purchasable || !complete || busy || !Number.isInteger(quantity) || quantity < (choice?.minQuantity || 1) || quantity > max} type="submit">{busy ? 'Оновлюємо кошик…' : 'Додати до кошика'}<Icon name="shopping-bag" /></button>
  </form>;
}
