'use client';
import { useEffect, useId, useRef, useState, type FocusEventHandler, type FormEvent, type KeyboardEvent, type KeyboardEventHandler } from 'react';
import { useRouter } from 'next/navigation';
import { money } from '@/lib/homepage-types';
import Icon from './Icon';
import { markSearchPick, track } from '@/lib/tracking';
import { responsive, SIZES } from '@/lib/image';

type Suggestion = { id: number; name: string; url: string; image: string; imageAlt: string; price: number | null; variable: boolean; category: string };
type Result = { query: string; products: Suggestion[]; total: number; error?: string };

const MIN_QUERY = 2;
const DELAY = 200;
const catalogUrl = (query: string) => '/catalog?q=' + encodeURIComponent(query);

type Props = { placeholder: string; id?: string; onKeyDown?: KeyboardEventHandler<HTMLFormElement>; onBlur?: FocusEventHandler<HTMLFormElement> };

// Header search: suggests up to 5 products as the visitor types; Enter opens the full catalog results.
// id, onKeyDown and onBlur let the header show and hide the field on phones (item 6.3).
export default function HeaderSearch({ placeholder, id: formId, onKeyDown, onBlur }: Props) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-suggestions`;
  const form = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const trimmed = query.trim();

  useEffect(() => { setQuery(new URLSearchParams(location.search).get('q') ?? ''); }, []);

  useEffect(() => {
    setActive(-1);
    if (trimmed.length < MIN_QUERY) { setResult(null); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/search?q=' + encodeURIComponent(trimmed), { signal: controller.signal });
        const data = await response.json();
        setResult({ query: trimmed, products: data.products ?? [], total: data.total ?? 0, error: response.ok ? undefined : data.error ?? 'Пошук тимчасово недоступний.' });
      } catch (error) {
        if ((error as Error).name !== 'AbortError') setResult({ query: trimmed, products: [], total: 0, error: 'Пошук тимчасово недоступний.' });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DELAY);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!form.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const products = result?.products ?? [];
  const expanded = open && trimmed.length >= MIN_QUERY && (loading || result !== null);

  function go(url: string) { setOpen(false); router.push(url); }
  function pick(product: Suggestion) {
    markSearchPick(product.url);
    if (result) track({ type: 'search_click', query: result.query, results: result.total });
    go(product.url);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active >= 0 && products[active]) return pick(products[active]);
    if (!trimmed) return;
    setOpen(false);
    track({ type: 'search', query: trimmed, results: result?.query === trimmed ? result.total : 0 });
    // A full load lets the catalog page read the new query even when it is already open.
    window.location.assign(catalogUrl(trimmed));
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') { setOpen(false); setActive(-1); return; }
    if (!products.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    setOpen(true);
    setActive((current) => event.key === 'ArrowDown' ? (current + 1) % products.length : (current <= 0 ? products.length : current) - 1);
  }

  return <form ref={form} id={formId} className="search" role="search" onSubmit={submit} onKeyDown={onKeyDown} onBlur={onBlur}>
    <Icon name="search" />
    <input name="search" type="search" aria-label="Пошук меблів" placeholder={placeholder} autoComplete="off" value={query}
      role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keyDown} />
    <button aria-label="Знайти товари" type="submit"><Icon name="arrow-right" /></button>
    {expanded && <div className="search-suggest">
      <ul id={listId} role="listbox" aria-label="Знайдені товари">
        {products.map((product, index) => <li key={product.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}>
          <a href={product.url} tabIndex={-1} onMouseEnter={() => setActive(index)} onClick={(event) => { event.preventDefault(); pick(product); }}>
            {product.image ? <img {...responsive(product.image, SIZES.thumb)} alt="" width="48" height="48" loading="lazy" /> : <span className="search-suggest__placeholder" aria-hidden="true"><Icon name="search" /></span>}
            <span className="search-suggest__text"><b>{product.name}</b><small>{product.category}</small></span>
            <span className="search-suggest__price">{product.price === null ? 'Ціну уточнюємо' : `${product.variable ? 'від ' : ''}${money(product.price)}`}</span>
          </a>
        </li>)}
      </ul>
      <p className="search-suggest__status" role="status">
        {result?.error ? result.error
          : loading && !products.length ? 'Шукаємо…'
          : result && !products.length ? `За запитом «${result.query}» нічого не знайдено.`
          : result && result.total > products.length ? <a href={catalogUrl(result.query)}>Усі результати ({result.total}) <Icon name="arrow-right" /></a>
          : null}
      </p>
    </div>}
  </form>;
}
