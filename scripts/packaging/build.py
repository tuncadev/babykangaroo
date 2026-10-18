"""Read the manufacturer's packaging («Габарити для ТТН») from a Viorina price list AI pack into desired.json.

    python3 build.py <ai-pack dir> <desired.json>

The AI pack is what `scripts/viorina-updates/supplier.py ai-pack <xlsx>` writes: sheets as cell tables and the
AI price extraction (extraction.json), whose base cells give the row each product/variation is priced from.
Output:
  products: {viorina key: {sheet, rows: [{when, cell, status, boxes, text, note}]}}  one per priced row
  cells:    {"Sheet!row": {status, boxes, text}}                                     every row, for add-ons
status: ready | check (read by hand or ambiguous, see note) | included (no box of its own) | missing.
"""
import json
import re
import sys
from pathlib import Path

DIM = r'(\d+(?:[.,]\d+)?)\s*[*хxХ×\-]\s*(\d+(?:[.,]\d+)?)\s*[*хxХ×]\s*(\d+(?:[.,]\d+)?)'
KG = r'(\d+(?:[.,]\d+)?)\s*кг'


def num(text):
    return float(text.replace(',', '.'))


def box(kg, length, width, height):
    return {'weight': kg, 'length': length, 'width': width, 'height': height}


# Notes that span rows, sit on the wrong row or are missing (checked by hand against the 13.10.2026 list).
OVERRIDES = {
    'product:dvospalne-lizhko-oscar-plus': ('check', [box(40, 200, 12, 102), box(25, 200, 30, 15), box(18, 80, 20, 5), box(15, 40, 30, 40), box(15, 40, 30, 40)],
        'Rows 37–38 together: 5 boxes for both sizes; box 3 is written «1 8 кг» (read as 18 kg).'),
    'product:stil-pismovij-chester': ('ready', [box(30, 133, 58, 11), box(30, 155, 35, 13)], 'Box 2/2 on the next row (K29).'),
    'product:stil-london': ('ready', [box(28, 183, 34, 10), box(30, 153, 58, 7)], 'Box 2/2 on the next row (K32).'),
    # Owner 2026-10-18: the «Boy та Princess» packaging (N27–N28) is for both chairs.
    'product:krislo-princess': ('ready', [box(30, 31, 96, 86), box(20, 103, 68, 9)], 'Owner: N27–N28 apply to Boy and Princess.'),
    'product:krislo-lizhkoboy': ('ready', [box(30, 31, 96, 86), box(20, 103, 68, 9)], 'Owner: N27–N28 apply to Boy and Princess.'),
    # Owner 2026-10-18: the ELIT mattress cover is really 1 kg 10×10×10 (as on the ЕЛІТ, ТОКІО, КІНДЕР-КУЛ sheets).
    'product:namatracnik-vodoneproneknij-elit': ('ready', [box(1, 10, 10, 10)], 'Owner: 1 kg 10×10×10.'),
    'product:lizhko-bantik': ('missing', [], 'The BANTIK row has no packaging.'),
    'product:shafa-kupe-2h-dverna': ('ready', [box(25, 200, 40, 10), box(25, 200, 40, 10), box(20, 200, 40, 10)], 'ШАФИ КУПЕ!J5 «2х та 3х дверні».'),
    'product:shafa-kupe-3h-dverna': ('ready', [box(25, 200, 40, 10), box(25, 200, 40, 10), box(20, 200, 40, 10)], 'ШАФИ КУПЕ!J5 «2х та 3х дверні».'),
    'product:shafa-kupe-4h-dverna': ('ready', [box(25, 200, 40, 10), box(25, 200, 40, 10), box(20, 200, 40, 10), box(20, 200, 40, 10)], 'ШАФИ КУПЕ!J6 «4х дверні».'),
    'product:lizhko-odnospalne-bedroom3': ('check', [box(30, 192, 92, 8)],
        'Listed twice: TEENAGER!K37 «30 кг 192*92*8» (price row, used) and БЕД-РУМ!K6 «22 кг 100*67*12 + 18 кг 193х24х14».'),
}


# Owner 2026-10-18: every mattress weighs 8 kg; its box is the mattress size × thickness.
MATTRESS_THICKNESS_CM = {'product:matrac-sonya-2-70mm': 7, 'product:matrac-sonya-2plus': 11, 'product:matrac-polskij': 12}
MATTRESS_KG = 8
# Owner 2026-10-18: the LED add-on is 1 kg 10×10×10 everywhere (the ЕЛІТ sheet's LED row has no note).
CELL_OVERRIDES = {'ЕЛІТ!75': ('ready', [box(1, 10, 10, 10)], 'Owner: LED 1 kg 10×10×10.')}


def mattress_box(size_text, thickness_cm):
    """'1900*800мм' -> 8 kg 190×80×thickness."""
    m = re.search(r'(\d{3,4})\s*[*хx×]\s*(\d{3,4})', size_text)
    return box(MATTRESS_KG, int(m.group(1)) / 10, int(m.group(2)) / 10, thickness_cm) if m else None


def parse(text):
    """'1-3 40 кг 140*12*102  2-3 25 кг …' -> (status, boxes, note)."""
    low = text.lower()
    if 'не потрібно додаткове місце' in low:
        return 'included', [], 'No box of its own (Viorina: «Не потрібно додаткове місце в ТТН»).'
    if 'згідно розміру матрацу' in low:
        return 'missing', [], 'Size «according to the mattress size», no weight.'
    clean = text.replace('5 Упаковок !!!', ' ')
    parts = re.split(r'(?:(?<=\s)|^)\d\s*[-/]\s*\d\.?(?=\s)', ' ' + clean)
    boxes = []
    for part in parts:
        k, d = re.search(KG, part), re.search(DIM, part)
        if not k and not d:
            continue
        if not k or not d:
            return 'missing', [], 'Size or weight missing: ' + text.strip()
        boxes.append(box(num(k.group(1)), *(num(x) for x in d.groups())))
    return ('ready', boxes, '') if boxes else ('missing', [], 'No packaging.')


def read_sheets(pack):
    sheets = {}
    for path in sorted((pack / 'sheets').glob('*.md')):
        name, rows = None, {}
        for line in path.read_text(encoding='utf-8').splitlines():
            m = re.match(r'# Sheet `(.+)`', line)
            if m:
                name = m.group(1)
                continue
            m = re.match(r'^(\d+): (.*)$', line)
            if m:
                cells = {}
                for part in re.split(r' \| (?=[A-Z]{1,2}: )', m.group(2)):
                    mm = re.match(r'([A-Z]{1,2}): ?(.*)', part, re.S)
                    if mm:
                        cells[mm.group(1)] = mm.group(2)
                rows[int(m.group(1))] = cells
        sheets[name] = rows
    return sheets


def packaging_text(rows, row):
    """The row's packaging cell: the column headed «Габарит…» of its block, else any non-name cell with «кг»."""
    for r in range(row, max(0, row - 40), -1):
        cells = rows.get(r, {})
        cols = [c for c, v in cells.items() if re.search('габарит', v, re.I)]
        if cols and r != row:
            return next((rows.get(row, {}).get(c, '').strip() for c in cols if rows.get(row, {}).get(c, '').strip()), '')
        if r != row and any(re.fullmatch(r'(гурт|опт)', v.strip(), re.I) for v in cells.values()):
            break  # this block's header has no packaging column
    return ' | '.join(v for c, v in rows.get(row, {}).items() if c not in ('A', 'B') and re.search('кг|ттн', v, re.I))


def main(pack_dir, out):
    pack = Path(pack_dir)
    sheets = read_sheets(pack)
    extraction = json.loads((pack / 'extraction.json').read_text(encoding='utf-8'))
    cells = {}
    for sheet, rows in sheets.items():
        for row in rows:
            text = packaging_text(rows, row)
            name = ' '.join(rows[row].get(c, '') for c in ('A', 'B'))
            if f'{sheet}!{row}' in CELL_OVERRIDES:
                status, boxes, note = CELL_OVERRIDES[f'{sheet}!{row}']
                cells[f'{sheet}!{row}'] = {'status': status, 'boxes': boxes, 'text': text, 'note': note}
            elif 'матрацу' in text.lower() and (thick := re.search(r'(\d{2,3})\s*мм', name)) and mattress_box(name, 0):
                # Mattress add-on row «Матрац … 110мм 1900*800 | Габарит (згідно розміру матрацу)».
                cells[f'{sheet}!{row}'] = {'status': 'ready', 'boxes': [mattress_box(name, int(thick.group(1)) / 10)], 'text': text,
                                           'note': f'Owner: mattress {MATTRESS_KG} kg, box = size × thickness.'}
            elif text:
                status, boxes, note = parse(text)
                if status != 'missing' or 'кг' in text or 'матрацу' in text.lower():  # skip column headings
                    cells[f'{sheet}!{row}'] = {'status': status, 'boxes': boxes, 'text': text, 'note': note}
    products = {}
    for product in extraction['products']:
        key, sheet = product['parent_key'], product['sheet']
        override = OVERRIDES.get(key)
        entries = []
        for base in product['base']:
            ref = (base.get('cost') or base.get('retail'))['cell']
            row = int(re.search(r'(\d+)$', ref).group(1))
            if override:
                status, boxes, note = override
                text = ''
            elif key in MATTRESS_THICKNESS_CM and mattress_box(' '.join(base['when'].values()), 0):
                status, boxes, text = 'ready', [mattress_box(' '.join(base['when'].values()), MATTRESS_THICKNESS_CM[key])], ''
                note = f'Owner: mattress {MATTRESS_KG} kg, box = size × thickness.'
            else:
                text = packaging_text(sheets[sheet], row)
                status, boxes, note = parse(text) if text else ('missing', [], 'No packaging in the price row.')
            entries.append({'when': base['when'], 'cell': f'{sheet}!{row}', 'status': status, 'boxes': boxes, 'text': text, 'note': note})
        products[key] = {'sheet': sheet, 'rows': entries}
    Path(out).write_text(json.dumps({'source': str(pack), 'products': products, 'cells': cells}, ensure_ascii=False, indent=1), encoding='utf-8')
    counts = {}
    for product in products.values():
        for entry in product['rows']:
            counts[entry['status']] = counts.get(entry['status'], 0) + 1
    print(json.dumps({'products': len(products), 'rows': counts, 'cells': len(cells)}, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
