"""Plan the move of add-on variations (pillow, LED, add-on mattress, side guard) into product add-ons.

For each product the plan lists: add-ons with selling price (derived from today's with/without variation
prices, else cost x the product's own markup), cost and source cells (from the verified AI price model),
the variations that will be removed, and the attributes dropped. Both environments then run the same
addons_migrate.php with the same plan.
"""
import json
import re
from collections import Counter
from decimal import Decimal, ROUND_CEILING
from pathlib import Path

# Shop attribute -> add-on. "with" values are the option that adds it; everything else is the base.
ADDON_ATTRIBUTES = {
    'Подушка': {'id': 'pillow', 'label': 'Подушка Еліт', 'with': r'^Додати'},
    'LED підсвітка': {'id': 'led', 'label': 'LED-підсвітка низу ліжка (5V + пульт)', 'with': r'^Підсвітка'},
    'Додати матрац': {'id': 'mattress-sonya-2-plus', 'label': 'Матрац Соня 2+ (110 мм)', 'with': r'^Додати'},
    'Захисний бортик': {'id': 'side-guard', 'label': 'Захисний бортик', 'with': r'^(З|Додати)'},
}


def whole(value):
    return str(Decimal(value).quantize(Decimal('.000001')).quantize(Decimal('1'), rounding=ROUND_CEILING).quantize(Decimal('.01')))


def plan(items, extraction, workbook_cells):
    """items: server export by key; extraction: AI models; workbook_cells: {sheet: {cell: value}}."""
    models = {m['parent_key']: m for m in extraction['products']}
    products = {}
    for item in items.values():
        products.setdefault(item['parent_key'], []).append(item)
    result = []
    for parent_key, variations in sorted(products.items()):
        present = {name: spec for name, spec in ADDON_ATTRIBUTES.items()
                   if any(name in (v.get('attributes') or {}) for v in variations)}
        if not present:
            continue
        model = models.get(parent_key, {})
        def is_with(variation, name):
            return bool(re.search(present[name]['with'], (variation['attributes'] or {}).get(name, '')))
        base = [v for v in variations if not any(is_with(v, n) for n in present)]
        removed = [v for v in variations if v not in base]
        other_attrs = sorted({k for v in variations for k in (v['attributes'] or {}) if k not in present})
        addons, issues = [], []
        for name, spec in present.items():
            # Model add-on entries for this attribute (AI price model, verified cells).
            entries = [a for a in model.get('addons', []) if name in a.get('when', {})]
            if not entries:
                issues.append(f'no price model for {name}')
                continue
            prices = []
            for entry in entries:
                when = {k: v for k, v in entry['when'].items() if k != name}
                cost_cell = (entry.get('cost') or {}).get('cell')
                retail_cell = (entry.get('retail') or {}).get('cell')
                cell = lambda ref: workbook_cells.get(ref.split('!')[0], {}).get(ref.split('!')[1]) if ref else None
                cost = cell(cost_cell)
                listed_retail = cell(retail_cell)
                # Selling price: the list's retail if present, else derived from today's variation prices.
                diffs = []
                for v in base:
                    if any((v['attributes'] or {}).get(k) != val for k, val in when.items()):
                        continue
                    target = {**v['attributes'], name: entry['when'][name]}
                    partner = next((w for w in removed if w['attributes'] == target), None)
                    if partner and v['regular_price'] and partner['regular_price']:
                        diffs.append(Decimal(str(partner['regular_price'])) - Decimal(str(v['regular_price'])))
                if listed_retail not in (None, ''):
                    price, how = whole(listed_retail), f'price list {retail_cell}'
                elif diffs:
                    common, count = Counter(diffs).most_common(1)[0]
                    price, how = whole(common), f'today\'s variation prices (with − without; {count}/{len(diffs)} pairs agree)'
                elif cost not in (None, ''):
                    ratios = [Decimal(str(v['regular_price'])) / Decimal(str(v['cost'])) for v in base if v['regular_price'] and v['cost']]
                    markup = sorted(ratios)[len(ratios) // 2] if ratios else Decimal('1.3')
                    price, how = whole(Decimal(str(cost)) * markup), f'cost × product markup {markup:.3f}'
                else:
                    issues.append(f'{name} {when}: no price')
                    continue
                prices.append({'when': when, 'price': price, 'cost': str(cost) if cost not in (None, '') else None,
                               'cells': {k: v for k, v in (('cost', cost_cell), ('retail', retail_cell)) if v}, 'how': how})
            addons.append({'id': spec['id'], 'label': spec['label'], 'attribute': name, 'prices': prices})
        result.append({'parent_key': parent_key, 'name': variations[0]['parent_name'], 'status': variations[0]['parent_status'],
                       'variations_before': len(variations), 'variations_after': len(base), 'remove_keys': sorted(v['key'] for v in removed),
                       'drop_attributes': sorted(present), 'keep_attributes': other_attrs, 'addons': addons, 'issues': issues,
                       'base_unpriced_after': sum(1 for v in base if not v['regular_price'])})
    return result


def report(products, code, path):
    lines = [f'# Add-on migration plan `{code}`', '',
             'Moves pillow / LED / add-on mattress / side guard from variations into product add-ons on the server and local. '
             '**Nothing has been applied.** Both databases are backed up first.', '',
             '| Product | Variations before → after | Add-ons (selling price; how) | Issues |', '|---|---|---|---|']
    for p in products:
        addons = '<br>'.join(f"{a['label']}: " + ', '.join(f"{pr['price']}{' ' + '/'.join(pr['when'].values()) if pr['when'] else ''} ({pr['how']})"
                                                          for pr in a['prices']) for a in p['addons'])
        lines.append(f"| {p['name']} ({p['status']}) | {p['variations_before']} → {p['variations_after']} | {addons} | {'; '.join(p['issues'])} |")
    lines += ['', f"Totals: {sum(p['variations_before'] for p in products)} → {sum(p['variations_after'] for p in products)} variations "
              f"in {len(products)} products.", '', f'Reply **migrate {code}** to apply, or ask for different add-on prices.', '']
    Path(path).write_text('\n'.join(lines))
