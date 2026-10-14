"""AI-read, script-verified price models for Viorina price lists.

The AI reads the workbook (as cell-referenced tables) and the shop catalog and writes one price
model per product: which cells give each variation's base price and which cells add option
surcharges, together with the value it read in every cell. This module never trusts those
values. It checks every cell and option against the real file and catalog, then computes each
variation's price from the verified cells.
"""
import json
import re
from decimal import Decimal
from pathlib import Path

from workbook import is_number, split_ref

INSTRUCTIONS = """# Price-list extraction (AI step)

Read every sheet in `sheets/` and the shop catalog in `catalog.md`, then write `extraction.json`
(start from `extraction.template.json`). The script verifies every cell you cite against the real
file, so cite cells exactly and write the value you read.

Per shop product (`parent_key` from the catalog) write one model:

- `sheet`: the sheet with its prices.
- `base`: one entry per price row. `when` names the shop attribute values (copied exactly from the
  catalog) that select it; `cost` = wholesale (гурт/опт), `retail` = retail (роздріб). Each is
  `{"cell": "Sheet!G25", "value": 6700}`, or `null` if the list has no such price. Every shop
  variation must match exactly one base entry. A 2-D grid (e.g. height × width) is one entry per cell.
- `addons`: prices of the product's **add-ons** listed in the catalog ("Add-ons" lines: id, label,
  condition). One entry per add-on price: `{"addon": "<id>", "when": {<condition, e.g. size>},
  "cost": {...}, "retail": {...} | null}`. Copy `when` exactly from the catalog's add-on condition
  (empty `{}` when it has none). A surcharge that is still a shop *attribute* (not an add-on) uses
  `when` naming that attribute value instead of `addon`. Options that do not change the price
  (colours, "Без …") need no entry.
- `discontinued`: rows or cells stating the item is no longer manufactured («Знято», «не
  виготовляється», …) as `{"when": {...}, "cell": "...", "text": "..."}`. Stock remarks do not count.
- `status`: "priced", "discontinued", or "not_in_list" (product absent from this list).
- `notes`: helpful context the owner should see but that needs no decision (e.g. "row includes 2 bedside
  tables", "sheet is wholesale only").
- `confirm`: questions the owner must answer before these prices are applied: any judgment you made
  (a size mapped to a differently named row, a column read without headers, two different prices
  for the same item, a promotion that might apply). Items with `confirm` go to the Check group.

Also list at the top level: `new_products` (price rows that match no shop product: sheet, rows, what
they are), and `observations` (anything unusual about the file as a whole).

Rules: never invent a value or a cell; if unsure, use `null` and explain in `notes`. Do not use
the current shop prices to "correct" what the list says; they are only for identifying products.

Owner decisions (2026-10-14). Apply these without asking again, and mention them in `notes`:
- The price list is the source of truth. When a shop size/name differs slightly from the list
  (e.g. ELIT shop `1550*700` = list «сп.м 1500*700», `1750` = 1700), use the list row.
- The same item with different prices in the list (e.g. on two sheets): use the HIGHEST price.
- KINDER-COOL: column G is wholesale even when its header cell is damaged (e.g. holds a number).
- A sheet without column headers (e.g. RICHI): first price column = cost (wholesale), second = selling price.
- Accessories sold as separate products (e.g. waterproof mattress protector): use a retail price
  from any sheet that lists one for that size.
Ask in `confirm` only for new kinds of judgment not covered above.
"""


def norm(text):
    return re.sub(r'\s+', ' ', str(text)).strip().lower()


def pack(book, items, folder, addons=None):
    """Write the AI's reading material: sheets as cell-referenced tables plus the shop catalog."""
    sheets_dir = folder / 'sheets'
    sheets_dir.mkdir(parents=True, exist_ok=True)
    for number, (name, cells) in enumerate(book.items(), 1):
        rows = {}
        for ref, value in cells.items():
            column, row = split_ref(ref)
            rows.setdefault(row, []).append((len(column), column, str(value).replace('\n', ' ').replace('|', '/')))
        lines = [f'# Sheet `{name}`', '', 'Each line: row number, then `Column: value` cells. Cite cells as `' + name + '!G25`.', '']
        for row in sorted(rows):
            lines.append(f'{row}: ' + ' | '.join(f'{col}: {value}' for _, col, value in sorted(rows[row])))
        safe = re.sub(r'[^\w-]+', '_', name, flags=re.UNICODE)
        (sheets_dir / f'{number:02d}-{safe}.md').write_text('\n'.join(lines) + '\n')
    products = {}
    for item in items.values():
        products.setdefault(item['parent_key'], []).append(item)
    lines = ['# Shop catalog (production)', '', 'Per product: key, name, status, attributes with all values, current price range.', '']
    for key, variations in sorted(products.items(), key=lambda p: p[1][0]['parent_name']):
        values = {}
        for v in variations:
            for name, value in (v.get('attributes') or {}).items():
                values.setdefault(name, set()).add(value)
        prices = sorted(Decimal(str(v['regular_price'])) for v in variations if v['regular_price'] not in (None, ''))
        costs = sorted(Decimal(str(v['cost'])) for v in variations if v['cost'] not in (None, ''))
        span = lambda xs: f'{xs[0]}–{xs[-1]}' if xs else 'none'
        lines += [f"## {variations[0]['parent_name']}", f"- key: `{key}`; status: {variations[0]['parent_status']}; "
                  f"variations: {len(variations)}; retail: {span(prices)}; cost: {span(costs)}"]
        lines += [f'- {name}: ' + ' / '.join(f'`{v}`' for v in sorted(vals)) for name, vals in sorted(values.items())]
        for addon in (addons or {}).get(key, []):
            for entry in addon['prices']:
                condition = json.dumps(entry.get('when') or {}, ensure_ascii=False)
                lines.append(f"- Add-on `{addon['id']}` ({addon['label']}), condition `{condition}`: retail {entry['price']}, cost {entry.get('cost', '—')}")
        lines.append('')
    (folder / 'catalog.md').write_text('\n'.join(lines))
    (folder / 'INSTRUCTIONS.md').write_text(INSTRUCTIONS)
    template = {'products': [{'parent_key': 'product:example', 'sheet': 'Sofia', 'status': 'priced',
                              'base': [{'when': {'Розмір спального місця': '1900*800мм'},
                                        'cost': {'cell': 'Sofia!G25', 'value': 6700}, 'retail': {'cell': 'Sofia!I25', 'value': 9547.5}}],
                              'addons': [{'when': {'Захисний бортик': 'З бортиком'},
                                          'cost': {'cell': 'Sofia!G27', 'value': 350}, 'retail': {'cell': 'Sofia!I27', 'value': 455}}],
                              'discontinued': [], 'notes': [], 'confirm': []}],
                'new_products': [], 'observations': []}
    (folder / 'extraction.template.json').write_text(json.dumps(template, ensure_ascii=False, indent=1))


class ModelCheck:
    """Verify an AI extraction against the workbook and catalog, then price every variation."""

    def __init__(self, extraction, book, items):
        self.book, self.items, self.problems = book, items, []
        self.models = {m['parent_key']: m for m in extraction.get('products', [])}
        self.extraction = extraction
        for key, model in self.models.items():
            for part in model.get('base', []) + model.get('addons', []):
                for field in ('cost', 'retail'):
                    self._verify_cell(key, part.get(field))
            for mark in model.get('discontinued', []):
                cell = mark.get('cell', '')
                actual = self._cell(cell)
                if actual is None or norm(mark.get('text', '')) not in norm(actual):
                    self.problems.append(f'{key}: discontinued evidence {cell} does not contain {mark.get("text")!r}')

    def _cell(self, ref):
        sheet, _, cell = (ref or '').partition('!')
        return self.book.get(sheet, {}).get(cell)

    def _verify_cell(self, key, reading):
        if not reading:
            return
        actual = self._cell(reading.get('cell'))
        if not is_number(actual):
            self.problems.append(f"{key}: {reading.get('cell')} is not a number in the file (AI read {reading.get('value')})")
            reading['verified'] = False
        elif abs(Decimal(str(actual)) - Decimal(str(reading.get('value', 'NaN')))) > Decimal('0.01'):
            self.problems.append(f"{key}: {reading['cell']} is {actual} in the file, AI read {reading.get('value')}")
            reading['verified'] = False
        else:
            reading['verified'] = True
            reading['actual'] = Decimal(str(actual))

    @staticmethod
    def _matches(when, attributes):
        attrs = {norm(k): norm(v) for k, v in (attributes or {}).items()}
        return all(attrs.get(norm(k)) == norm(v) for k, v in when.items())

    def reading(self, item):
        """Return {'cost', 'retail', 'cells', 'discontinued', 'issue'} for one variation, or None if unmodelled."""
        model = self.models.get(item['parent_key'])
        if not model:
            return None
        attrs = item.get('attributes') or {}
        hits = [m for m in model.get('discontinued', []) if self._matches(m.get('when', {}), attrs)]
        if hits or model.get('status') == 'discontinued':
            return {'discontinued': True, 'cells': [h.get('cell') for h in hits], 'notes': model.get('notes', []), 'confirm': model.get('confirm', [])}
        if model.get('status') == 'not_in_list':
            return {'issue': 'AI: product not in this list', 'notes': model.get('notes', []), 'confirm': model.get('confirm', [])}
        bases = [b for b in model.get('base', []) if self._matches(b.get('when', {}), attrs)]
        if len(bases) != 1:
            return {'issue': f'AI model matches {len(bases)} base prices for this variation', 'notes': model.get('notes', []), 'confirm': model.get('confirm', [])}
        # Add-ons stored as product add-ons ("addon" key) are priced separately, not into the variation.
        parts = bases + [a for a in model.get('addons', []) if 'addon' not in a and self._matches(a.get('when', {}), attrs)]
        result = {'cells': [], 'notes': model.get('notes', []), 'confirm': model.get('confirm', [])}
        for field in ('cost', 'retail'):
            readings = [p.get(field) for p in parts]
            if any(r is None or not r.get('verified') for r in readings):
                result[field] = None  # A component is missing or failed verification.
            else:
                result[field] = sum((r['actual'] for r in readings), Decimal(0))
                result['cells'] += [r['cell'] for r in readings]
        return result

    def addon_reading(self, parent_key, addon_id, when):
        """Verified AI reading for one stored add-on price: {'cost', 'retail', 'cells'} or None."""
        model = self.models.get(parent_key) or {}
        target = {norm(k): norm(v) for k, v in (when or {}).items()}
        for entry in model.get('addons', []):
            if entry.get('addon') == addon_id and {norm(k): norm(v) for k, v in entry.get('when', {}).items()} == target:
                result = {'cells': []}
                for field in ('cost', 'retail'):
                    reading = entry.get(field)
                    result[field] = reading['actual'] if reading and reading.get('verified') else None
                    if reading and reading.get('verified'):
                        result['cells'].append(reading['cell'])
                return result
        return None

    def coverage(self):
        modelled = set(self.models)
        products = {i['parent_key'] for i in self.items.values()}
        return {'modelled': len(modelled & products), 'unknown_keys': sorted(modelled - products),
                'not_modelled': sorted(products - modelled)}


def load_extraction(path):
    return json.loads(Path(path).read_text())
