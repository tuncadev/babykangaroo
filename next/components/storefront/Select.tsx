'use client';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Icon from './Icon';
/** prefix: shown before the label (e.g. a flag); short: what the closed select shows instead of the label. */
export type SelectOption = { value: string; label: string; disabled?: boolean; prefix?: ReactNode; short?: string; hint?: string };
type Props = { label: string; value: string; options: SelectOption[]; onChange: (value: string) => void; disabled?: boolean; className?: string };

export default function Select({ label, value, options, onChange, disabled = false, className = '' }: Props) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef({ text: '', time: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState({ above: false, height: 260 });
  const selected = options.find((option) => option.value === value);
  const enabled = options.flatMap((option, index) => option.disabled ? [] : [index]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const resize = () => setOpen(false);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', resize);
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', resize); };
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);
  function show(index?: number) {
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) {
      const dialog = root.current?.closest('dialog')?.getBoundingClientRect();
      const below = Math.min(window.innerHeight, dialog?.bottom ?? window.innerHeight) - rect.bottom - 16;
      const above = rect.top - Math.max(0, dialog?.top ?? 0) - 16;
      const useAbove = below < Math.min(options.length * 42 + 12, 260) && above > below;
      setPlacement({ above: useAbove, height: Math.max(80, Math.min(260, useAbove ? above : below)) });
    }
    const current = options.findIndex((option) => option.value === value && !option.disabled);
    setActive(index ?? (current >= 0 ? current : enabled[0] ?? -1));
    setOpen(true);
  }
  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    trigger.current?.focus();
  }
  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
    if (event.key === 'Tab') { setOpen(false); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      let index: number;
      if (event.key === 'Home') index = enabled[0] ?? -1;
      else if (event.key === 'End') index = enabled.at(-1) ?? -1;
      else if (!open) { show(); return; }
      else { const position = enabled.indexOf(active); index = enabled[(position + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length] ?? -1; }
      if (open) setActive(index); else show(index);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active); else show();
      return;
    }
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      const now = Date.now();
      search.current = { text: (now - search.current.time < 700 ? search.current.text : '') + event.key.toLocaleLowerCase('uk'), time: now };
      const match = enabled.find((index) => options[index].label.toLocaleLowerCase('uk').startsWith(search.current.text));
      if (match !== undefined) { if (open) setActive(match); else show(match); }
    }
  }
  return <div ref={root} className={`bk-select ${className}`} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button ref={trigger} type="button" role="combobox" className="bk-select__trigger" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-options`} aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined} disabled={disabled || !options.length} onKeyDown={keyDown} onClick={() => open ? setOpen(false) : show()}>
      {selected?.prefix}<span>{selected?.short ?? selected?.label ?? 'Оберіть варіант'}</span><Icon name="chevron-down" />
    </button>
    {open && <ul ref={list} id={`${id}-options`} role="listbox" aria-label={label} className={`bk-select__options ${placement.above ? 'bk-select__options--above' : ''}`} style={{ maxHeight: placement.height }} onMouseDown={(event) => event.preventDefault()}>
      {options.map((option, index) => <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value === value} aria-disabled={option.disabled || undefined} className={`bk-select__option ${active === index ? 'is-active' : ''}`} onPointerMove={() => { if (!option.disabled) setActive(index); }} onClick={() => choose(index)}>{option.prefix}<span className="bk-select__label">{option.label}</span>{option.hint && <span className="bk-select__hint">{option.hint}</span>}{option.value === value && <span className="bk-select__check" aria-hidden="true">✓</span>}</li>)}
    </ul>}
  </div>;
}
