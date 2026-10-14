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
        outcomes = {money(total([layout.value(layout.new, layout.new_ref(field_refs[i]) or '!A0') for i in c]), ceiling)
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
        new[field] = money(total([layout.value(layout.new, t) for t in targets]), ceiling)

    cost_changed = new['cost'] not in (None, 'review') and not same(new['cost'], item['cost'])
    retail_changed = new['regular_price'] not in (None, 'review') and not same(new['regular_price'], item['regular_price'] or None)
    if not (cost_changed or retail_changed or notes):
        return None
    entry.update(action='update_price' if cost_changed or retail_changed else 'review',
                 new={k: v for k, v in new.items() if v not in (None, 'review')},
                 evidence=[m or r for m, r in zip(mapped, refs)], notes=notes)
    return entry


def reproduce(refs, stored, ceiling, layout):
    """Index lists of evidence components that reproduce the stored baseline value.

    The import summed all components, except that an add-on mattress fell back from the bed's
    sheet to the mattress sheet, recording both. So try the full set, then each one-omitted set.
    """
    def value(indices):
        return money(total([layout.value(layout.old, refs[i]) for i in indices]), ceiling)
    every = list(range(len(refs)))
    if same(value(every), stored):
        return [every]
    candidates = [[i for i in every if i != skip] for skip in every if len(refs) > 1]
    return [c for c in candidates if same(value(c), stored)]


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
    return money(amount.quantize(Decimal('.000001')), True)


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




def snapshot(item):
    return {'regular_price': money(Decimal(str(item['regular_price'])), True) if item.get('regular_price') not in (None, '') else None,
            'cost': money(Decimal(str(item['cost'])), False) if item.get('cost') not in (None, '') else None,
            'stock_status': item['stock_status']}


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
            entry = {k: item[k] for k in ('key', 'parent_key', 'parent_name', 'parent_status', 'sku', 'options')}
            if action == 'discontinue':
                if item['stock_status'] != 'outofstock':
                    entries.append({**entry, 'action': 'discontinue', 'evidence': [change.get('evidence', '')], 'notes': []})
                continue
            new = {}
            for field, ceiling in (('regular_price', True), ('cost', False)):
                if change.get(field) not in (None, ''):
                    new[field] = money(Decimal(str(change[field]).replace(' ', '').replace(',', '.')), ceiling)
            if not new:
                rejected.append({'text': json.dumps(change, ensure_ascii=False), 'reason': 'no regular_price or cost'})
                continue
            current = snapshot(item)
            if all(same(new[f], current[f]) for f in new):
                continue
            entries.append({**entry, 'action': 'update_price', 'new': new, 'evidence': [], 'notes': [],
                            'source_text': change.get('evidence', '')})
    return entries, rejected


def attach_current(entries, server, local):
    """Record each environment's current values; apply.php refuses items that changed afterwards."""
    for entry in entries:
        entry['current'] = {env: snapshot(items[entry['key']]) for env, items in (('server', server), ('local', local))
                            if entry['key'] in items}
        entry['drift'] = entry['current'].get('server') != entry['current'].get('local')
    return entries


def plan_id(plan):
    canonical = json.dumps([[c['key'], c['action'], c.get('new'), c.get('suggested_regular_price')] for c in plan['changes']],
                           sort_keys=True, ensure_ascii=False)
    return hashlib.sha256((plan['source'] + canonical).encode()).hexdigest()[:8]


def write_csv(plan, path):
    with path.open('w', newline='') as handle:
        writer = csv.writer(handle)
        writer.writerow(['action', 'product', 'options', 'sku', 'status', 'server_price', 'new_price', 'suggested_price',
                         'server_cost', 'new_cost', 'local_price', 'local_differs', 'notes'])
        for c in plan['changes']:
            server, local, new = c['current'].get('server', {}), c['current'].get('local', {}), c.get('new', {})
            writer.writerow([c['action'], c['parent_name'], c['options'], c['sku'], c['parent_status'],
                             server.get('regular_price'), new.get('regular_price', ''), c.get('suggested_regular_price', ''),
                             server.get('cost'), new.get('cost', ''), local.get('regular_price'), 'yes' if c['drift'] else '',
                             ' | '.join(c.get('notes', []))])


def report(plan, path):
    changes = [c for c in plan['changes'] if c['action'] == 'update_price']
    gone = [c for c in plan['changes'] if c['action'] == 'discontinue']
    review = [c for c in plan['changes'] if c.get('notes') and c['action'] != 'discontinue']
    lines = [f"# Supplier update plan `{plan['id']}`", '',
             f"Source: {plan['source']}. Generated {plan['generated_at']}. Current values read from the production server "
             f"(primary) and local. **Nothing has been applied.**", '',
             '## Summary', '',
             f"- Price updates ready: **{len(changes)}** variations in {len({c['parent_key'] for c in changes})} products",
             f"- Remove from sale (out of stock, explicit supplier statement): **{len(gone)}**",
             f"- Need your decision: **{len(review)}** (selling price kept until you decide)",
             f"- New rows / products to review: **{len(plan['added_rows'])}**; rows missing from the list (report only): **{len(plan['missing_rows'])}**",
             f"- Lines that could not be matched: **{len(plan['rejected'])}**",
             f"- Items whose local values differ from the server (each environment is checked separately): **{sum(c['drift'] for c in plan['changes'])}**", '',
             'Full per-variation list with current and new prices: `changes.csv`.', '']
    by_product = {}
    for c in changes:
        by_product.setdefault((c['parent_name'], c['parent_status']), []).append(c)
    if changes:
        lines += ['## Price updates (server price → new)', '', '| Product | Status | Variations | Selling price | Cost |', '|---|---|---|---|---|']
        for (name, status), rows in sorted(by_product.items()):
            def spread(key):
                pairs = [(c['current'].get('server', {}).get(key), c['new'][key]) for c in rows if c['new'].get(key)]
                if not pairs:
                    return 'unchanged'
                olds, news = sorted(Decimal(str(o or 0)) for o, _ in pairs), sorted(Decimal(n) for _, n in pairs)
                span = lambda v: f'{v[0]}' if v[0] == v[-1] else f'{v[0]}…{v[-1]}'
                return f'{len(pairs)}×: {span(olds)} → {span(news)}'
            lines.append(f"| {name} | {status} | {len(rows)} | {spread('regular_price')} | {spread('cost')} |")
        lines.append('')
    if gone:
        lines += ['## Remove from sale → out of stock', '']
        lines += [f"- {c['parent_name']} — {c['options'] or c['sku']} ({'; '.join(map(str, c['evidence']))})" for c in gone]
        lines.append('')
    if review:
        lines += ['## Needs your decision', '']
        groups = {}
        for c in review:
            groups.setdefault((c['parent_name'], tuple(re.sub(r'[A-Z]+\d+', '#', n) for n in c['notes'])), []).append(c)
        for (name, _), rows in sorted(groups.items()):
            suggested = sorted({Decimal(r['suggested_regular_price']) for r in rows if r.get('suggested_regular_price')})
            hint = f" Suggested selling price: {suggested[0]}–{suggested[-1]}." if suggested else ''
            lines.append(f"- **{name}** — {len(rows)} variations: {rows[0]['notes'][0]}{hint}")
        lines.append('')
    for title, rows in (('New rows in the price list (possible new products: use the new-product flow)', plan['added_rows']),
                        ('Rows missing from the new list (report only)', plan['missing_rows']),
                        ('New «discontinued» wording in the list', plan['discontinued_marks']),
                        ('Not matched (not applied)', plan['rejected'])):
        if rows:
            lines += [f'## {title}', '']
            lines += [f"- {r.get('sheet', '')}{'!' + str(r.get('row') or r.get('cell')) if (r.get('row') or r.get('cell')) else ''} "
                      f"{r.get('label') or r.get('text')}{' — ' + r['reason'] if r.get('reason') else ''}" for r in rows]
            lines.append('')
    lines += ['## Confirm', '', f"Reply **deploy {plan['id']}** to apply exactly this plan to the server and local, "
              f"or **deploy {plan['id']} with suggested prices**, or describe changes. Both environments keep receipts for rollback.", '']
    path.write_text('\n'.join(lines))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--workbook', type=Path, help='New Viorina price list .xlsx')
    source.add_argument('--changes', type=Path, help='Agent-written changes.json (prices/removals stated in an email)')
    parser.add_argument('--baseline', type=Path, help='Workbook the current prices came from (workbook mode)')
    parser.add_argument('--source', help='Human label, e.g. "email 2026-10-08 vd@viorinadeko.com: Зміна вартості"')
    args = parser.parse_args()
    from environments import Local, Server
    server, local = Server('plans').export(), Local().export()
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    added = removed = marked = []
    if args.workbook:
        baseline = args.baseline or Path(state.get('baseline_workbook', FIRST_BASELINE))
        if sha(baseline) == sha(args.workbook):
            sys.exit('The new workbook is identical to the baseline; nothing to plan.')
        layout = Layout(load(baseline), load(args.workbook))
        added, removed, marked = structure(layout)
        # Evidence and stored prices come from production (the primary environment).
        entries, rejected = [e for e in (evaluate(i, layout) for i in server.values()) if e], []
        out, label = args.workbook.resolve().parent, args.source or f'price list {args.workbook.name}'
        extra = {'workbook': str(args.workbook.resolve()), 'workbook_sha256': sha(args.workbook),
                 'baseline': str(baseline), 'baseline_sha256': sha(baseline)}
    else:
        document = json.loads(args.changes.read_text())
        entries, rejected = from_changes(document, server)
        out, label = args.changes.resolve().parent, args.source or document.get('source', args.changes.name)
        extra = {'changes_file': str(args.changes.resolve()), 'effective_date': document.get('effective_date')}
    plan = {'source': label, 'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
            'items_checked': {'server': len(server), 'local': len(local)}, **extra,
            'changes': attach_current(entries, server, local), 'added_rows': added, 'missing_rows': removed,
            'discontinued_marks': marked, 'rejected': rejected}
    plan['id'] = plan_id(plan)
    (out / 'plan.json').write_text(json.dumps(plan, ensure_ascii=False, indent=1))
    write_csv(plan, out / 'changes.csv')
    report(plan, out / 'REPORT.md')
    counts = {a: sum(c['action'] == a for c in plan['changes']) for a in ('update_price', 'discontinue', 'review')}
    print(json.dumps({'plan_id': plan['id'], 'report': str(out / 'REPORT.md'), **counts,
                      'needs_decision': sum(bool(c.get('notes')) for c in plan['changes']),
                      'rejected': len(rejected), 'added_rows': len(added), 'missing_rows': len(removed)}, ensure_ascii=False))


if __name__ == '__main__':
    main()
