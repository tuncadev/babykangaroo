'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { NovaPoshtaEntry, NovaPoshtaPage } from '@/lib/nova-poshta';
type Props = {
  name: string; label: string; placeholder: string; error: string; invalid: boolean; disabled?: boolean; required?: boolean;
  /** Text shown in the field (the chosen entry's name, or what the customer typed). */
  value: string; selected: boolean; minChars: number;
  search: (query: string, page: number) => Promise<NovaPoshtaPage>;
  onType: (text: string) => void; onSelect: (entry: NovaPoshtaEntry) => void;
};
/** Searchable list (combobox) for a Nova Poshta city or branch; only an entry picked from the list counts. */
export default function NovaPoshtaField({ name, label, placeholder, error, invalid, disabled, required = true, value, selected, minChars, search, onType, onSelect }: Props) {
  const list = useId();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NovaPoshtaEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(-1);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const root = useRef<HTMLDivElement>(null);
  const query = selected ? '' : value.trim();
  useEffect(() => {
    if (!open || disabled || query.length < minChars) { setItems([]); setHasMore(false); return; }
    let current = true;
    setState('loading');
    const timer = setTimeout(() => {
      search(query, page).then((result) => {
        if (!current) return;
        setItems((before) => page === 1 ? result.items : [...before, ...result.items]);
        setHasMore(result.hasMore); setState('idle');
      }).catch(() => { if (current) setState('failed'); });
    }, page === 1 ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [open, disabled, query, page, minChars, search]);
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const choose = (entry: NovaPoshtaEntry) => { onSelect(entry); setOpen(false); setActive(-1); };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); setOpen(true);
      setActive((index) => Math.max(0, Math.min(items.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
    } else if (event.key === 'Enter' && open && items[active]) { event.preventDefault(); choose(items[active]); }
    else if (event.key === 'Escape') setOpen(false);
  };
  const status = state === 'failed' ? 'Не вдалося завантажити список. Спробуйте ще раз.'
    : state === 'loading' && !items.length ? 'Шукаємо…'
    : query.length < minChars ? 'Введіть щонайменше 2 літери.'
    : !items.length ? 'Нічого не знайдено.' : '';
  return <div className={`checkout-field checkout-field--wide np-field${invalid ? ' has-error' : ''}`} ref={root}>
    <label htmlFor={`${list}-input`}><span>{label}</span></label>
    <input id={`${list}-input`} name={name} value={value} placeholder={placeholder} disabled={disabled} autoComplete="off"
      role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list" aria-invalid={invalid}
      aria-required={required || undefined} aria-describedby={invalid ? `${list}-error` : undefined}
      aria-activedescendant={open && active >= 0 ? `${list}-${active}` : undefined}
      onFocus={() => setOpen(true)} onKeyDown={keys}
      onChange={(event) => { onType(event.target.value); setPage(1); setActive(-1); setOpen(true); }} />
    {open && !disabled && <div className="np-field__list">
      <ul id={list} role="listbox">{items.map((item, index) => <li key={item.ref} id={`${list}-${index}`} role="option" aria-selected={index === active}
        onMouseDown={(event) => { event.preventDefault(); choose(item); }}>{item.name}{item.type === 'locker' && <small>Поштомат</small>}</li>)}</ul>
      {status && <p className="np-field__status" role="status">{status}</p>}
      {hasMore && <button type="button" className="np-field__more" disabled={state === 'loading'} onMouseDown={(event) => event.preventDefault()} onClick={() => setPage((current) => current + 1)}>Показати ще</button>}
    </div>}
    <small id={`${list}-error`} data-field-error>{invalid ? error : ''}</small>
  </div>;
}
