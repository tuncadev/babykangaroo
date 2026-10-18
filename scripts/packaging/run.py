"""Manufacturer packaging into local WordPress and production, with the confirmed-data-changes flow.

    python3 run.py build <ai-pack dir> <run dir>          desired.json from a Viorina price list AI pack
    python3 run.py plan <run dir> [local|production]      plan-<env>.json + REPORT-<env>.md, prints the code
    python3 run.py apply <run dir> <env> <code> [statuses]   dry run, apply, read back; receipt-<env>.json
    python3 run.py rollback <run dir> <env>               restore receipt-<env>.json

Production first (the owner replies «deploy <code>» with the production plan's code), then local.
statuses: ready,check,included (default) — e.g. «ready,included» leaves the hand-read items out.
Production needs the babykangaroo-packaging mu-plugin released. Tools run from a per-run server folder that
is removed afterwards (scripts/viorina-updates/environments.py).
"""
import collections
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'viorina-updates'))
import environments  # noqa: E402

environments.TOOLS = [HERE / 'packaging.php']
NAMES = {'local': 'local', 'production': 'production'}


def env(name, run):
    return environments.Local() if name == 'local' else environments.Server(Path(run).name)


def tool(environment, *args):
    script = HERE / 'packaging.php' if environment.name == 'local' else 'packaging.php'
    return environment.wp_eval(script, *args).strip().splitlines()[-1]


def report(plan, path):
    lines = [f"# Packaging plan, {plan['site']}", '', f"Code: **{plan['code']}** · planned {plan['planned_at']}", '']
    by = collections.defaultdict(list)
    for change in plan['changes']:
        by[change['name']].append(change)
    lines += [f"{len(plan['changes'])} changes in {len(by)} products; {len(plan['missing'])} items without data.", '', '## Changes', '']
    for name, changes in sorted(by.items()):
        lines.append(f'### {name}')
        for c in changes:
            boxes = c['after']['boxes'] if c['kind'] == 'addon' else c['after']
            what = 'included in the item’s boxes' if c['kind'] == 'addon' and c['after']['included'] else \
                ('; '.join(f"{b['weight']:g} kg {b['length']:g}×{b['width']:g}×{b['height']:g}" for b in boxes) or 'inherits the product')
            target = {'product': 'product', 'variation': f"variation {c.get('label') or c.get('variation')}", 'addon': f"add-on {c.get('label')}"}[c['kind']]
            flag = ' **(check)**' if c['status'] == 'check' else ''
            lines.append(f"- {target}: {what}{flag}" + (f" — {c['note']}" if c.get('note') and c['note'] != 'inherits the product' else ''))
        lines.append('')
    lines += ['## Without data (not changed)', '']
    for (name, addon, reason), items in collections.Counter((m.get('name', m['product']), m.get('addon', ''), m['reason']) for m in plan['missing']).items():
        lines.append(f"- {name}{' — add-on ' + addon if addon else ''}: {reason}" + (f' ({items} variations)' if items > 1 else ''))
    Path(path).write_text('\n'.join(lines) + '\n', encoding='utf-8')


def main(argv):
    if len(argv) < 3:
        sys.exit(__doc__)
    command, run = argv[1], Path(argv[2])
    if command == 'build':
        run = Path(argv[3])
        run.mkdir(parents=True, exist_ok=True)
        subprocess.run([sys.executable, '-I', str(HERE / 'build.py'), argv[2], str(run / 'desired.json')], check=True)
        return
    if command == 'plan':
        for name in (argv[3:4] or ['production', 'local']):
            e = env(name, run)
            target = e.put(run / 'desired.json', 'desired.json')
            out = str(run / f'plan-{name}.json') if name == 'local' else f'{e.workdir}/plan.json'
            print(name, tool(e, 'plan', target, out))
            e.get(out, run / f'plan-{name}.json')
            report(json.loads((run / f'plan-{name}.json').read_text(encoding='utf-8')), run / f'REPORT-{name}.md')
        return
    name, statuses = argv[3], (argv[5] if len(argv) > 5 else 'ready,check,included')
    e = env(name, run)
    if command == 'apply':
        plan = json.loads((run / f'plan-{name}.json').read_text(encoding='utf-8'))
        if plan['code'] != argv[4]:
            sys.exit(f"Code {argv[4]} does not match the {name} plan ({plan['code']}).")
        target = e.put(run / f'plan-{name}.json', 'plan.json')
        print('dry-run', tool(e, 'dry-run', target, statuses))
        receipt = str(run / f'receipt-{name}.json') if name == 'local' else f'{e.workdir}/receipt.json'
        print('apply', tool(e, 'apply', target, receipt, statuses))
        e.get(receipt, run / f'receipt-{name}.json')
        print('readback', tool(e, 'readback', target, statuses))
    elif command == 'rollback':
        target = e.put(run / f'receipt-{name}.json', 'receipt.json')
        print('rollback', tool(e, 'rollback', target))
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main(sys.argv)
