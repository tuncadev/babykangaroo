'use client';
import type { CSSProperties, ReactNode } from 'react';
import Icon from '@/components/storefront/Icon';
import { PRICE_BUCKETS, type Choice, type FilterKey, type Selection, type Taxonomy } from '@/lib/catalog-facets';

type Props = {
  taxonomy: Taxonomy;
  selection: Selection;
  choices: { colors: Choice[]; sizes: Choice[]; options: Choice[] };
  count: (key: FilterKey, id: string) => number;
  onToggle: (key: FilterKey, id: string) => void;
  onClearGroup: (key: FilterKey) => void;
  onClearAll: () => void;
};

export default function CatalogFilters({ taxonomy, selection, choices, count, onToggle, onClearGroup, onClearAll }: Props) {
  function row(key: FilterKey, choice: Choice) {
    const checked = selection[key].includes(choice.id);
    const total = count(key, choice.id);
    const disabled = total === 0 && !checked;
    return <label className={`filter-check${disabled ? ' is-disabled' : ''}`} key={choice.id}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={() => onToggle(key, choice.id)} />
      <span className="filter-check-box" />
      {choice.hex && <span className="filter-swatch" style={{ '--swatch': choice.hex } as CSSProperties} />}
      <span className="filter-check-label">{choice.label}</span>
      <span className="filter-count">{total}</span>
    </label>;
  }

  function group(key: FilterKey, title: string, body: ReactNode, open = true) {
    const selected = selection[key].length;
    return <details className="filter-group" key={key} open={open}>
      <summary className="filter-group-toggle"><span>{title}{selected > 0 && <b className="filter-badge">{selected}</b>}</span><Icon name="chevron-down" /></summary>
      <div className="filter-group-body">
        {body}
        {selected > 0 && <button type="button" className="filter-group-reset" onClick={() => onClearGroup(key)}>Скинути</button>}
      </div>
    </details>;
  }

  const tree = <>{taxonomy.tree.map(({ parent, children }) => children.length
    ? <div className="filter-tree" key={parent.id}>
      <p className="filter-tree__parent"><span>{parent.name}</span><span className="filter-count">{count('category', parent.slug)}</span></p>
      {children.map((child) => row('category', { id: child.slug, label: child.name }))}
    </div>
    : <div className="filter-tree" key={parent.id}>{row('category', { id: parent.slug, label: parent.name })}</div>)}</>;

  const anySelected = Object.values(selection).some((list) => list.length > 0);
  return <>
    <div className="filter-panel-heading"><strong>Фільтри</strong>{anySelected && <button onClick={onClearAll}>Очистити все</button>}</div>
    {group('category', 'Категорія', tree)}
    {taxonomy.collections.length > 0 && group('collection', 'Колекція', taxonomy.collections.map((collection) => row('collection', collection)))}
    {choices.sizes.length > 0 && group('size', 'Розмір спального місця', choices.sizes.map((choice) => row('size', choice)))}
    {choices.colors.length > 0 && group('color', 'Колір', choices.colors.map((choice) => row('color', choice)))}
    {choices.options.length > 0 && group('option', 'Опції на вибір', choices.options.map((choice) => row('option', choice)), false)}
    {group('price', 'Ціна', PRICE_BUCKETS.map((bucket) => row('price', { id: bucket.id, label: bucket.label })))}
  </>;
}
