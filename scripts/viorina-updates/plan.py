#!/usr/bin/env python3
"""Build an apply-ready supplier plan from a Viorina price list or an agent-written changes file.

Current values are read from BOTH environments (production server = primary, plus local) and
every item is addressed by supplier key. Read-only. Writes plan.json, changes.csv and REPORT.md;
the plan ID is the confirmation code the owner must give to supplier.py apply.
"""
import argparse
import csv
import difflib
import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from decimal import Decimal, ROUND_CEILING
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
STATE = ROOT / '.agents/artifacts/viorina-updates/state.json'
FIRST_BASELINE = Path('/home/strangedenial/Documents/Kangaroo/01_Prices/ЗАГАЛЬНИИ〓 ПРАИ〓С VIORINA 12-09-26 (2).xlsx')
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / 'scripts/viorina-import'))
from workbook import load, is_number, split_ref  # noqa: E402
from pricing import money  # noqa: E402  Same rounding as the original import.

def price(value, retail):
    """Owner rule (2026-10-14): selling prices are whole hryvnias, rounded UP; costs keep kopecks (half-up)."""
    if value is None:
        return None
    if not retail:
        return money(value, False)
    whole = Decimal(str(value)).quantize(Decimal('.000001')).quantize(Decimal('1'), rounding=ROUND_CEILING)
    return str(whole.quantize(Decimal('.01')))


# Explicit supplier wording for "no longer manufactured". Stock declarations are deliberately ignored.
DISCONTINUED = re.compile(r'знят|не\s+виготовля|не\s+виробля|припинен|виведен', re.I)


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def row_labels(cells):
    """Row number -> label used for alignment (product-name columns A/B, else the row's text cells)."""
    rows = {}
    for ref, value in cells.items():
        col, row = split_ref(ref)
        if not is_number(value):
            rows.setdefault(row, {})[col] = ' '.join(str(value).split())
    for row in {split_ref(ref)[1] for ref in cells}:
        rows.setdefault(row, {})
    labels = {}
    for row, texts in rows.items():
        named = [texts[c] for c in ('A', 'B') if c in texts]
        labels[row] = ' | '.join(named) if named else ' | '.join(texts[c] for c in sorted(texts, key=lambda c: (len(c), c)))
    return labels


def map_rows(old_cells, new_cells):
    """Align rows by label sequence; returns (old row -> new row, removed old rows, added new rows)."""
    old, new = row_labels(old_cells), row_labels(new_cells)
    old_rows, new_rows = sorted(old), sorted(new)
    matcher = difflib.SequenceMatcher(None, [old[r] for r in old_rows], [new[r] for r in new_rows], autojunk=False)
    mapping = {}
    for block in matcher.get_matching_blocks():
        for i in range(block.size):
            mapping[old_rows[block.a + i]] = new_rows[block.b + i]
    removed = [r for r in old_rows if r not in mapping and old[r]]
    added = [r for r in new_rows if r not in set(mapping.values()) and new[r]]
    return mapping, removed, added, old, new


class Layout:
    def __init__(self, old_book, new_book):
        self.old, self.new, self.sheets = old_book, new_book, {}
        for name in old_book:
            if name in new_book:
                self.sheets[name] = map_rows(old_book[name], new_book[name])

    def new_ref(self, ref):
        sheet, cell = ref.split('!')
        if sheet not in self.sheets:
            return None
        col, row = split_ref(cell)
        target = self.sheets[sheet][0].get(row)
        return f'{sheet}!{col}{target}' if target else None

    def value(self, book, ref):
        sheet, cell = ref.split('!')
        return book.get(sheet, {}).get(cell)

    def row_label(self, ref):
        sheet, cell = ref.split('!')
        return self.sheets[sheet][4].get(split_ref(cell)[1], '')


def total(values):
    if any(v is None or not is_number(v) for v in values):
        return None
    return sum((Decimal(str(v)) for v in values), Decimal(0))


def components(refs):
    """Stored evidence is (cost, retail) pairs; a single reference is a cost-only wardrobe cell."""
    if len(refs) == 1:
        return refs, []
    return refs[0::2], refs[1::2]


def same(a, b):
    return (a is None and b is None) or (a is not None and b is not None and Decimal(str(a)) == Decimal(str(b)))


def evaluate(item, layout):
    """Return a plan entry for one simple product/variation, or None when nothing changes."""
    pricing = item['pricing'] or {}
    refs = pricing.get('evidence_cells') or []
    entry = {k: item[k] for k in ('key', 'parent_key', 'parent_name', 'parent_status', 'sku', 'options')}
    if not refs:
        return None  # Never priced from the workbook; nothing to compare.
    mapped = [layout.new_ref(r) for r in refs]
    new_values = [layout.value(layout.new, m) if m else None for m in mapped]
    flagged = [m for m, v in zip(mapped, new_values) if v and DISCONTINUED.search(str(v))]
    flagged += [m for m in mapped if m and DISCONTINUED.search(layout.row_label(m))]
    if flagged:
        if item['stock_status'] == 'outofstock':
            return None
        entry.update(action='discontinue', evidence=sorted(set(flagged)),
                     notes=[f'{m}: {layout.value(layout.new, m) or layout.row_label(m)}' for m in sorted(set(flagged))])
        return entry

    cost_refs, retail_refs = components(refs)
    notes, new = [], {}
    for field, field_refs, stored, ceiling in (('cost', cost_refs, pricing.get('cost'), False),
                                               ('regular_price', retail_refs, pricing.get('regular_price'), True)):
        if stored is None:
            new[field] = None  # Unresolved at import (owner policy); stays unresolved.
            continue
        candidates = reproduce(field_refs, stored, ceiling, layout)
        # Equal source cells can make several combinations reproduce; they must also agree on the new value.
        outcomes = {price(total([layout.value(layout.new, layout.new_ref(field_refs[i]) or '!A0') for i in c]), ceiling)
                    for c in candidates}
        if not candidates or len(outcomes) > 1:
            notes.append(f'{field}: stored {stored} is not reproducible from baseline cells {field_refs}; review manually.')
            new[field] = 'review'
            continue
        used = candidates[0]
        field_refs = [field_refs[i] for i in used]
        targets = [layout.new_ref(r) for r in field_refs]
        missing = [r for r, t in zip(field_refs, targets) if t is None]
        blank = [t for t in targets if t and not is_number(layout.value(layout.new, t))]
        if missing or blank:
            notes.append(f'{field}: supplier removed {", ".join(missing + blank)}; old value kept.')
            new[field] = 'review'
            if field == 'regular_price':
                entry['suggested_regular_price'] = suggest(field_refs, targets, [cost_refs[i] for i in used], layout)
            continue
        new[field] = price(total([layout.value(layout.new, t) for t in targets]), ceiling)

    cost_changed = new['cost'] not in (None, 'review') and not same(new['cost'], item['cost'])
    retail_changed = new['regular_price'] not in (None, 'review') and not same(new['regular_price'], item['regular_price'] or None)
    entry.update(action='update_price' if cost_changed or retail_changed else 'review' if notes else 'unchanged',
                 new={k: v for k, v in new.items() if v not in (None, 'review')},
                 evidence=[m or r for m, r in zip(mapped, refs)], notes=notes)
    return entry


def reproduce(refs, stored, ceiling, layout):
    """Index lists of evidence components that reproduce the stored baseline value.

    The import summed all components, except that an add-on mattress fell back from the bed's
    sheet to the mattress sheet, recording both. So try the full set, then each one-omitted set.
    """
    def matches(indices):
        amount = total([layout.value(layout.old, refs[i]) for i in indices])
        # Stored selling prices may be kopeck-exact (before 2026-10-14) or whole hryvnias (owner rule since).
        return same(money(amount, ceiling), stored) or (ceiling and same(price(amount, True), stored))
    every = list(range(len(refs)))
    if matches(every):
        return [every]
    candidates = [[i for i in every if i != skip] for skip in every if len(refs) > 1]
    return [c for c in candidates if matches(c)]


def suggest(retail_refs, targets, cost_refs, layout):
    """For a removed retail component, scale its old retail by the component's wholesale change."""
    amount = Decimal(0)
    for old_retail, target, cost_ref in zip(retail_refs, targets, cost_refs):
        value = layout.value(layout.new, target) if target else None
        if is_number(value):
            amount += Decimal(str(value))
            continue
        old_cost, new_cost = layout.value(layout.old, cost_ref), layout.value(layout.new, layout.new_ref(cost_ref) or '!A0')
        if not (is_number(old_cost) and is_number(new_cost) and is_number(layout.value(layout.old, old_retail))) or Decimal(old_cost) == 0:
            return None
        amount += Decimal(layout.value(layout.old, old_retail)) * Decimal(new_cost) / Decimal(old_cost)
    return price(amount, True)


def structure(layout):
    added, removed = [], []
    for name, (_, gone, new_rows, old_labels, new_labels) in layout.sheets.items():
        removed += [{'sheet': name, 'row': r, 'label': old_labels[r]} for r in gone]
        added += [{'sheet': name, 'row': r, 'label': new_labels[r]} for r in new_rows]
    added += [{'sheet': s, 'row': None, 'label': 'NEW SHEET'} for s in layout.new if s not in layout.old]
    removed += [{'sheet': s, 'row': None, 'label': 'SHEET REMOVED'} for s in layout.old if s not in layout.new]
    marked = [{'sheet': s, 'cell': c, 'text': v} for s, cells in layout.new.items() for c, v in cells.items()
              if DISCONTINUED.search(str(v)) and not DISCONTINUED.search(str(layout.old.get(s, {}).get(c, '')))]
    return added, removed, marked




# Thresholds for "unusual" changes that need the owner's explicit approval.
MAX_CHANGE = Decimal('0.20')      # more than ±20 % on selling price or cost
MAX_MARGIN_SHIFT = Decimal('0.08')  # retail/cost ratio moves more than 8 % relative
CATEGORIES = ('ready', 'check', 'conflict', 'decision')


def snapshot(item):
    return {'regular_price': money(Decimal(str(item['regular_price'])), True) if item.get('regular_price') not in (None, '') else None,
            'cost': money(Decimal(str(item['cost'])), False) if item.get('cost') not in (None, '') else None,
            'stock_status': item['stock_status']}


def base_entry(item):
    return {k: item[k] for k in ('key', 'parent_key', 'parent_name', 'parent_status', 'sku', 'options')}


def script_reading(entry, current):
    """Normalise the cell-evidence result to {'regular_price', 'cost'} (None = unresolved)."""
    if entry is None:
        return None
    if entry['action'] == 'discontinue':
        return {'discontinued': True, 'cells': entry['evidence']}
    reading = {'cells': entry.get('evidence', [])}
    for field in ('regular_price', 'cost'):
        if field in entry.get('new', {}):
            reading[field] = entry['new'][field]
        elif any(n.startswith(field) for n in entry.get('notes', [])):
            reading[field] = None
        else:
            reading[field] = current[field]
    return reading


def ai_reading(reading):
    if reading is None or reading.get('issue'):
        return reading
    if reading.get('discontinued'):
        return reading
    return {'regular_price': price(reading['retail'], True) if reading.get('retail') is not None else None,
            'cost': price(reading['cost'], False) if reading.get('cost') is not None else None,
            'cells': reading.get('cells', []), 'notes': reading.get('notes', []), 'confirm': reading.get('confirm', [])}


def unusual(current, new):
    flags = []
    for field, label in (('regular_price', 'selling price'), ('cost', 'cost')):
        old, value = current.get(field), new.get(field)
        if old in (None, '') or value in (None, '') or Decimal(old) == 0:
            continue
        change = (Decimal(value) - Decimal(old)) / Decimal(old)
        if change < 0:
            flags.append(f'{label} decreases {old} → {value}')
        elif change > MAX_CHANGE:
            flags.append(f'{label} rises {change:.0%} ({old} → {value})')
    retail = new.get('regular_price') or current.get('regular_price')
    cost = new.get('cost') or current.get('cost')
    if retail and cost and Decimal(retail) < Decimal(cost):
        flags.append(f'selling price {retail} below cost {cost}')
    if all(current.get(f) for f in ('regular_price', 'cost')) and retail and cost and Decimal(current['cost']) and Decimal(cost):
        old_ratio = Decimal(current['regular_price']) / Decimal(current['cost'])
        new_ratio = Decimal(retail) / Decimal(cost)
        if abs(new_ratio - old_ratio) / old_ratio > MAX_MARGIN_SHIFT:
            flags.append(f'margin ratio {old_ratio:.2f} → {new_ratio:.2f}')
    return flags


def combine(item, script, ai, have_ai):
    """Compare the two readings for one variation; return a categorised plan entry or None."""
    current = snapshot(item)
    entry = {**base_entry(item), 'readings': {'script': script, 'ai': ai}, 'flags': [], 'notes': []}
    if (script and script.get('discontinued')) or (ai and ai.get('discontinued')):
        if current['stock_status'] == 'outofstock':
            return None
        both = bool(script and script.get('discontinued')) and bool(ai and ai.get('discontinued'))
        entry.update(action='discontinue', category='ready' if both else 'check',
                     evidence=(script or {}).get('cells', []) + (ai or {}).get('cells', []))
        if not both:
            entry['flags'].append('only one reading says discontinued')
        return entry
    new, conflicts = {}, {}
    for field in ('regular_price', 'cost'):
        s = script.get(field) if script else None
        a = ai.get(field) if ai and not ai.get('issue') else None
        if s is not None and a is not None:
            if same(s, a):
                new[field] = s
            else:
                conflicts[field] = {'script': s, 'ai': a}
        elif s is not None or a is not None:
            value = s if s is not None else a
            if not same(value, current[field]):
                new[field] = value
                entry['flags'].append(f"{'AI' if s is None else 'script'} reading only for {field}")
            else:
                new[field] = value
    if ai and ai.get('issue'):
        entry['notes'].append(ai['issue'])
    if ai and ai.get('notes'):
        entry['notes'] += [f'AI note: {n}' for n in ai['notes']]
    if ai and ai.get('confirm'):
        entry['flags'] += [f'AI asks: {q}' for q in ai['confirm']]
    if not have_ai:
        entry['flags'].append('no AI reading (script only)')
    changed = {f: v for f, v in new.items() if v is not None and not same(v, current[f])}
    unresolved = [f for f in ('regular_price', 'cost') if f not in new and f not in conflicts and current[f] is not None]
    if not changed and not conflicts and not (unresolved and (script or ai)):
        return None
    entry['flags'] += unusual(current, changed)
    entry['new'] = changed
    entry['action'] = 'update_price'
    entry['evidence'] = (script or {}).get('cells') or (ai or {}).get('cells') or []
    if conflicts:
        entry['category'], entry['conflicts'] = 'conflict', conflicts
    elif unresolved:
        entry['category'] = 'decision' if 'regular_price' in unresolved else 'check'
        entry['notes'] += [f'{f} not found in this list by either reading' for f in unresolved]
    elif entry['flags'] or any(not n.startswith('AI note:') for n in entry['notes']):
        entry['category'] = 'check'
    else:
        entry['category'] = 'ready'
    return entry


def addon_key(parent_key, addon_id, when):
    return f"{parent_key}#addon:{addon_id}#{json.dumps(when or {}, sort_keys=True, ensure_ascii=False)}"


def addon_snapshot(entry):
    return {'regular_price': money(Decimal(str(entry['price'])), True) if entry.get('price') not in (None, '') else None,
            'cost': money(Decimal(str(entry['cost'])), False) if entry.get('cost') not in (None, '') else None,
            'stock_status': 'instock'}


def addon_entries(server, addons, layout, check):
    """Price changes for stored product add-ons: AI reading vs the add-on's recorded source cells."""
    names = {i['parent_key']: (i['parent_name'], i['parent_status']) for i in server.values()}
    entries = []
    for parent_key, product_addons in addons.items():
        for addon in product_addons:
            for stored in addon['prices']:
                when, cells = stored.get('when') or {}, stored.get('cells') or {}
                current = addon_snapshot(stored)
                script = {'cells': []}
                for field, cell_field, retail in (('cost', 'cost', False), ('regular_price', 'retail', True)):
                    target = layout.new_ref(cells[cell_field]) if cells.get(cell_field) else None
                    value = layout.value(layout.new, target) if target else None
                    script[field] = price(Decimal(str(value)), retail) if is_number(value) else None
                    if target and is_number(value):
                        script['cells'].append(target)
                ai = check.addon_reading(parent_key, addon['id'], when) if check else None
                if ai:
                    ai = {'regular_price': price(ai['retail'], True) if ai.get('retail') is not None else None,
                          'cost': price(ai['cost'], False) if ai.get('cost') is not None else None, 'cells': ai['cells']}
                name, status = names.get(parent_key, (parent_key, ''))
                entry = {'key': addon_key(parent_key, addon['id'], when), 'parent_key': parent_key, 'parent_name': name,
                         'parent_status': status, 'sku': '', 'options': f"Add-on: {addon['label']} {' '.join(when.values())}".strip(),
                         'readings': {'script': script, 'ai': ai}, 'flags': [], 'notes': [], 'action': 'update_addon',
                         'addon': {'id': addon['id'], 'when': when}}
                new, conflicts = {}, {}
                for field in ('regular_price', 'cost'):
                    s, a = script.get(field), (ai or {}).get(field)
                    if s is not None and a is not None and not same(s, a):
                        conflicts[field] = {'script': s, 'ai': a}
                    elif s is not None or a is not None:
                        value = s if s is not None else a
                        if (s is None or a is None) and not same(value, current[field]):
                            entry['flags'].append(f"{'AI' if s is None else 'script'} reading only for add-on {field}")
                        new[field] = value
                if not check:
                    entry['flags'].append('no AI reading (script only)')
                changed = {f: v for f, v in new.items() if v is not None and not same(v, current[f])}
                retail_missing = 'regular_price' not in new and 'regular_price' not in conflicts
                cost_changed = 'cost' in changed and current['cost'] and current['regular_price']
                if not changed and not conflicts:
                    continue
                entry['flags'] += unusual(current, changed)
                entry['new'], entry['evidence'] = changed, script['cells'] or (ai or {}).get('cells', [])
                if conflicts:
                    entry['category'], entry['conflicts'] = 'conflict', conflicts
                elif retail_missing and cost_changed:
                    # Add-on retail is not in the list: keep the owner's price unless the suggestion is approved.
                    entry['category'] = 'decision'
                    entry['notes'].append('add-on selling price not in this list; current price kept unless suggested prices are approved')
                    entry['suggested_regular_price'] = price(Decimal(current['regular_price']) * Decimal(changed['cost']) / Decimal(current['cost']), True)
                elif entry['flags']:
                    entry['category'] = 'check'
                else:
                    entry['category'] = 'ready'
                entries.append(entry)
    return entries


def from_changes(document, server):
    """Validate an agent-written changes file (prices or discontinuations stated in an email)."""
    entries, rejected = [], list(document.get('unmatched', []))
    children = {}
    for item in server.values():
        children.setdefault(item['parent_key'], []).append(item)
    for change in document['changes']:
        action, key = change.get('action', 'price'), change.get('key', '')
        targets = [server[key]] if key in server else children.get(key, []) if action == 'discontinue' else []
        if not targets:
            rejected.append({'text': json.dumps(change, ensure_ascii=False), 'reason': f'unknown or non-variation key {key!r}'})
            continue
        for item in targets:
            entry = {**base_entry(item), 'flags': [], 'notes': [], 'readings': {'ai': change}}
            if action == 'discontinue':
                if item['stock_status'] != 'outofstock':
                    entries.append({**entry, 'action': 'discontinue', 'category': 'check', 'evidence': [change.get('evidence', '')]})
                continue
            new = {}
            for field, ceiling in (('regular_price', True), ('cost', False)):
                if change.get(field) not in (None, ''):
                    new[field] = price(Decimal(str(change[field]).replace(' ', '').replace(',', '.')), ceiling)
            if not new:
                rejected.append({'text': json.dumps(change, ensure_ascii=False), 'reason': 'no regular_price or cost'})
                continue
            current = snapshot(item)
            changed = {f: v for f, v in new.items() if not same(v, current[f])}
            if not changed:
                continue
            flags = unusual(current, changed)
            # Keep the recorded price cells: text evidence goes to source_text, not evidence_cells.
            entries.append({**entry, 'action': 'update_price', 'new': changed, 'evidence': [],
                            'source_text': change.get('evidence', ''), 'flags': flags, 'category': 'check' if flags else 'ready'})
    return entries, rejected


def attach_current(entries, server, local, addons=None):
    """Record each environment's current values; apply.php refuses items that changed afterwards."""
    addons = addons or {}
    for entry in entries:
        if entry['action'] == 'update_addon':
            entry['current'] = {}
            for env in ('server', 'local'):
                for addon in addons.get(env, {}).get(entry['parent_key'], []):
                    for stored in addon['prices'] if addon['id'] == entry['addon']['id'] else []:
                        if (stored.get('when') or {}) == entry['addon']['when']:
                            entry['current'][env] = addon_snapshot(stored)
            entry['drift'] = entry['current'].get('server') != entry['current'].get('local')
            continue
        entry['current'] = {env: snapshot(items[entry['key']]) for env, items in (('server', server), ('local', local))
                            if entry['key'] in items}
        entry['drift'] = entry['current'].get('server') != entry['current'].get('local')
    return entries


def plan_id(plan):
    canonical = json.dumps([[c['key'], c['action'], c.get('category'), c.get('new'), c.get('conflicts'),
                             c.get('suggested_regular_price')] for c in plan['changes']], sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256((plan['source'] + canonical).encode()).hexdigest()[:8]


def write_csv(plan, path):
    with path.open('w', newline='') as handle:
        writer = csv.writer(handle)
        writer.writerow(['category', 'action', 'product', 'options', 'sku', 'status', 'server_price', 'new_price', 'server_cost',
                         'new_cost', 'script_price', 'ai_price', 'script_cost', 'ai_cost', 'suggested_price', 'flags', 'notes',
                         'local_differs'])
        for c in sorted(plan['changes'], key=lambda c: (CATEGORIES.index(c['category']), c['parent_name'], c['options'])):
            server, new = c['current'].get('server', {}), c.get('new', {})
            script, ai = c.get('readings', {}).get('script') or {}, c.get('readings', {}).get('ai') or {}
            writer.writerow([c['category'], c['action'], c['parent_name'], c['options'], c['sku'], c['parent_status'],
                             server.get('regular_price'), new.get('regular_price', ''), server.get('cost'), new.get('cost', ''),
                             script.get('regular_price', ''), ai.get('regular_price', ''), script.get('cost', ''), ai.get('cost', ''),
                             c.get('suggested_regular_price', ''), ' | '.join(c.get('flags', [])), ' | '.join(c.get('notes', [])),
                             'yes' if c['drift'] else ''])


def report(plan, path):
    by_cat = {cat: [c for c in plan['changes'] if c['category'] == cat] for cat in CATEGORIES}
    lines = [f"# Supplier update plan `{plan['id']}`", '',
             f"Source: {plan['source']}. Generated {plan['generated_at']}. Current values from the production server (primary) and local. "
             "**Nothing has been applied.**", '']
    if plan.get('warnings'):
        lines += ['## ⚠ Warnings', ''] + [f'- {w}' for w in plan['warnings']] + ['']
    lines += ['## Summary', '',
              f"- **Ready** (AI and script readings agree, nothing unusual): **{len(by_cat['ready'])}**",
              f"- **Check** (unusual change, or only one reading): **{len(by_cat['check'])}**",
              f"- **Conflict** (readings disagree; you choose): **{len(by_cat['conflict'])}**",
              f"- **Decision** (no selling price in the list; suggestion available): **{len(by_cat['decision'])}**",
              f"- Removals from sale among these: **{sum(c['action'] == 'discontinue' for c in plan['changes'])}**",
              f"- AI extraction problems (cells/options that failed verification): **{len(plan.get('extraction_problems', []))}**",
              f"- Products not modelled by the AI: **{len((plan.get('coverage') or {}).get('not_modelled', []))}**",
              f"- Local values differing from the server: **{sum(c['drift'] for c in plan['changes'])}**", '',
              'Every variation with both readings, flags and notes: `changes.csv`.', '']

    def table(rows):
        out, groups = [], {}
        for c in rows:
            groups.setdefault(c['parent_name'], []).append(c)
        for name, items in sorted(groups.items()):
            def span(field, source):
                values = sorted({Decimal(str(source(c)[field])) for c in items if source(c).get(field) not in (None, '')})
                return '' if not values else str(values[0]) if len(values) == 1 else f'{values[0]}…{values[-1]}'
            now, new = (lambda c: c['current'].get('server', {})), (lambda c: c.get('new', {}))
            flags = sorted({f for c in items for f in c.get('flags', []) + c.get('notes', [])})
            out.append(f"| {name} | {len(items)} | {span('regular_price', now)} → {span('regular_price', new) or '='} | "
                       f"{span('cost', now)} → {span('cost', new) or '='} | {'; '.join(flags[:3])}{' …' if len(flags) > 3 else ''} |")
        return ['| Product | Var. | Selling price (server → new) | Cost | Flags / notes |', '|---|---|---|---|---|'] + out + ['']
    for cat, title in (('ready', 'Ready'), ('check', 'Check: unusual or single-reading'), ('conflict', 'Conflicts: readings disagree'),
                       ('decision', 'Decision: selling price missing')):
        if by_cat[cat]:
            lines += [f'## {title}', ''] + table(by_cat[cat])
    if by_cat['conflict']:
        lines += ['Conflicting values (script vs AI), first 20:', '']
        lines += [f"- {c['parent_name']} — {c['options']}: " + '; '.join(f"{f}: script {v['script']} / AI {v['ai']}" for f, v in c['conflicts'].items())
                  for c in by_cat['conflict'][:20]] + ['']
    for title, rows in (('AI extraction problems (not used)', plan.get('extraction_problems', [])),
                        ('AI observations', plan.get('observations', [])),
                        ('Possible new products (use the new-product flow)', plan.get('new_products', []) + [r['label'] for r in plan['added_rows']]),
                        ('Rows missing from the new list (report only)', [f"{r['sheet']}!{r['row']}: {r['label']}" for r in plan['missing_rows']]),
                        ('Products not modelled by the AI', (plan.get('coverage') or {}).get('not_modelled', [])),
                        ('Not matched (email changes)', [f"{r.get('text')} — {r.get('reason', '')}" for r in plan['rejected']])):
        if rows:
            lines += [f'## {title}', ''] + [f'- {r if isinstance(r, str) else json.dumps(r, ensure_ascii=False)}' for r in rows] + ['']
    lines += ['## Approve', '',
              f"- **deploy {plan['id']}**: apply the Ready group only.",
              f"- Add groups explicitly: **deploy {plan['id']} + check**, **+ conflicts use AI** / **+ conflicts use script**, "
              "**+ suggested prices**. Or name products to exclude or change.",
              '- Every apply does a dry run on both environments first; server first, then local; receipts allow rollback.', '']
    path.write_text('\n'.join(lines))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--workbook', type=Path, help='New Viorina price list .xlsx')
    source.add_argument('--changes', type=Path, help='Agent-written changes.json (prices/removals stated in an email)')
    parser.add_argument('--ai', type=Path, help='AI extraction.json for the workbook (see supplier.py ai-pack)')
    parser.add_argument('--baseline', type=Path, help='Workbook the current prices came from (workbook mode)')
    parser.add_argument('--source', help='Human label, e.g. "email 2026-10-08 vd@viorinadeko.com: Зміна вартості"')
    parser.add_argument('--warning', action='append', default=[], help='Message-level warning shown at the top of the report')
    args = parser.parse_args()
    from environments import Local, Server
    server_env, local_env = Server('plans'), Local()
    server, local = server_env.export(), local_env.export()
    addons = {'server': server_env.addons, 'local': local_env.addons}
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    added = removed = marked = []
    extra = {}
    if args.workbook:
        baseline = args.baseline or Path(state.get('baseline_workbook', FIRST_BASELINE))
        if sha(baseline) == sha(args.workbook):
            sys.exit('The new workbook is identical to the baseline; nothing to plan.')
        book = load(args.workbook)
        layout = Layout(load(baseline), book)
        added, removed, marked = structure(layout)
        check = None
        if args.ai:
            from ai_model import ModelCheck, load_extraction
            extraction = load_extraction(args.ai)
            check = ModelCheck(extraction, book, server)
            extra.update(extraction_problems=check.problems, coverage=check.coverage(),
                         observations=extraction.get('observations', []), new_products=extraction.get('new_products', []),
                         ai_file=str(args.ai.resolve()))
        entries = []
        for item in server.values():
            script = evaluate(item, layout)
            current = snapshot(item)
            entry = combine(item, script_reading(script, current), ai_reading(check.reading(item)) if check else None, bool(check))
            if entry:
                if script and script.get('suggested_regular_price'):
                    entry['suggested_regular_price'] = script['suggested_regular_price']
                if script and script.get('notes'):
                    entry['notes'] += [f'script: {n}' for n in script['notes']]
                entries.append(entry)
        entries += addon_entries(server, server_env.addons, layout, check)
        rejected = []
        out = args.workbook.resolve().parent / f'plan-{args.workbook.stem}'
        label = args.source or f'price list {args.workbook.name}'
        extra.update(workbook=str(args.workbook.resolve()), workbook_sha256=sha(args.workbook),
                     baseline=str(baseline), baseline_sha256=sha(baseline), discontinued_marks=marked)
    else:
        document = json.loads(args.changes.read_text())
        entries, rejected = from_changes(document, server)
        out, label = args.changes.resolve().parent, args.source or document.get('source', args.changes.name)
        extra.update(changes_file=str(args.changes.resolve()), effective_date=document.get('effective_date'))
    out.mkdir(parents=True, exist_ok=True)
    plan = {'source': label, 'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'items_checked': {'server': len(server), 'local': len(local)}, 'warnings': args.warning, **extra,
            'changes': attach_current(entries, server, local, addons), 'added_rows': added, 'missing_rows': removed, 'rejected': rejected}
    plan['id'] = plan_id(plan)
    (out / 'plan.json').write_text(json.dumps(plan, ensure_ascii=False, indent=1, default=str))
    write_csv(plan, out / 'changes.csv')
    report(plan, out / 'REPORT.md')
    counts = {cat: sum(c['category'] == cat for c in plan['changes']) for cat in CATEGORIES}
    print(json.dumps({'plan_id': plan['id'], 'plan_dir': str(out), **counts,
                      'discontinue': sum(c['action'] == 'discontinue' for c in plan['changes']),
                      'extraction_problems': len(extra.get('extraction_problems', [])), 'rejected': len(rejected),
                      'warnings': len(args.warning)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
