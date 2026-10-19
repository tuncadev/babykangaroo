#!/usr/bin/env python3
"""BabyKangaroo supplier updates - one consistent flow for every Viorina Deko change.

  supplier.py mail [--days 14]                 collect new Viorina mail (IMAP, read-only) and plan its price lists
  supplier.py catalog [--search TEXT]          production catalog with supplier keys (for mapping email text)
  supplier.py ai-pack X.xlsx                   sheets + catalog + instructions for the AI reading (plan-<name>/ai/)
  supplier.py plan --workbook X.xlsx [--ai plan-X/ai/extraction.json] | --changes changes.json [--source LABEL]
  supplier.py apply PLAN.json --confirm ID [--include-check] [--conflicts ai|script] [--use-suggested]
  supplier.py rollback PLAN_DIR                restore both environments from the receipts
  supplier.py new prepare SPEC.json            build a new-product bundle (WebP images) and print its code
  supplier.py new create BUNDLE --confirm ID   create identical drafts locally and on the server
  supplier.py new publish KEY... [--confirm ID]   publish priced drafts on both (prints the code first)
  supplier.py rename-option KEY ATTRIBUTE OLD NEW [--confirm ID]   rename an option value on both (undo: swap OLD/NEW)
  supplier.py addons-plan --ai EXTRACTION.json --workbook X.xlsx   plan moving add-on variations into product add-ons
  supplier.py addons-migrate ADDONS-PLAN.json --confirm ID          DB backups, dry run, then server and local

Nothing is changed without the confirmation code from the plan or bundle the owner approved.
Products are matched by supplier key on both environments, never by post ID.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parents[1] / 'scripts/viorina-import'))
from environments import Local, Server  # noqa: E402
from fetch import BASE, load_state, save_state  # noqa: E402
from plan import price  # noqa: E402  Selling prices: whole hryvnias, rounded up.


def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')


def run_plan(*args):
    result = subprocess.run([sys.executable, str(HERE / 'plan.py'), *map(str, args)], capture_output=True, text=True)
    if result.returncode:
        raise SystemExit(result.stderr.strip() or result.stdout.strip())
    return json.loads(result.stdout.strip().splitlines()[-1])


def workbook_differences(paths):
    """Describe how several price lists attached to one email differ (cell counts per sheet)."""
    from workbook import load
    books = {Path(p).name: load(p) for p in paths}
    names = list(books)
    notes = []
    for other in names[1:]:
        a, b = books[names[0]], books[other]
        diff = {s: sum(a.get(s, {}).get(r) != b.get(s, {}).get(r) for r in set(a.get(s, {})) | set(b.get(s, {})))
                for s in set(a) | set(b)}
        changed = {s: n for s, n in diff.items() if n}
        if changed:
            notes.append(f"This email has different price lists: {names[0]} vs {other} differ in " +
                         ', '.join(f'{s} ({n} cells)' for s, n in sorted(changed.items())) + '. Confirm which one is valid.')
    return notes


def cmd_ai_pack(args):
    from ai_model import pack
    from workbook import load
    folder = args.workbook.resolve().parent / f'plan-{args.workbook.stem}' / 'ai'
    server = Server('plans')
    pack(load(args.workbook), server.export(), folder, server.addons)
    print(json.dumps({'ai_folder': str(folder), 'read': ['INSTRUCTIONS.md', 'catalog.md', 'sheets/'],
                      'write': str(folder / 'extraction.json'),
                      'then': f'supplier.py plan --workbook {args.workbook} --ai {folder / "extraction.json"}'}, ensure_ascii=False))


def cmd_mail(args):
    from mail import accounts, collect
    entries = collect(args.days, args.message)
    mailboxes = {'checked': [user for user, password in accounts() if password],
                 'not_checked': [user for user, password in accounts() if not password]}
    if not entries:
        print(json.dumps({'new_messages': 0, 'mailboxes': mailboxes}))
        return
    for entry in entries:
        entry['plans'] = []
        warnings = workbook_differences(entry['spreadsheets']) if len(entry['spreadsheets']) > 1 else []
        entry['warnings'] = warnings
        for workbook in entry['spreadsheets']:
            try:
                # Script-only preliminary plan + AI pack; the agent then writes extraction.json and re-plans with --ai.
                extra = [arg for w in warnings for arg in ('--warning', w)]
                entry['plans'].append(run_plan('--workbook', workbook, '--source',
                                               f"email {entry['date'][:10]} {entry['from']}: {entry['subject']}", *extra))
                cmd_ai_pack(argparse.Namespace(workbook=Path(workbook)))
            except SystemExit as error:
                entry['plans'].append({'workbook': workbook, 'error': str(error)})
        # Without a spreadsheet the agent reads body.txt and writes changes.json (see the skill).
        entry['needs_text_extraction'] = not entry['spreadsheets']
    print(json.dumps({'new_messages': len(entries), 'mailboxes': mailboxes, 'messages': entries}, ensure_ascii=False, indent=1))


def cmd_catalog(args):
    terms = [t.lower() for t in (args.search or '').split()]
    for item in sorted(Server('plans').export().values(), key=lambda i: (i['parent_name'], i['options'])):
        line = f"{item['key']}\t{item['parent_name']}\t{item['options']}\t{item['regular_price']}\t{item['cost']}\t{item['stock_status']}\t{item['parent_status']}"
        if all(t in line.lower() for t in terms):
            print(line)


def plan_code(plan):
    sys.path.insert(0, str(HERE))
    from plan import plan_id
    return plan_id(plan)


def cmd_apply(args):
    path = args.plan.resolve()
    plan = json.loads(path.read_text())
    if args.confirm != plan['id'] or plan_code(plan) != plan['id']:
        raise SystemExit('Confirmation code does not match this plan (or the plan file was edited). Re-plan and confirm again.')
    folder = path.parent
    if (folder / 'receipt-server.json').exists() or (folder / 'receipt-local.json').exists():
        raise SystemExit('This plan already has receipts; it was applied. Create a fresh plan.')
    # Only the approved groups are applied: Ready always; Check / Conflicts / Decision only when named.
    selected = []
    for change in plan['changes']:
        category = change.get('category', 'ready')
        if category == 'check' and not args.include_check:
            continue
        if category == 'conflict':
            if not args.conflicts:
                continue
            change = {**change, 'new': {**change.get('new', {}),
                                        **{f: v[args.conflicts] for f, v in change['conflicts'].items() if v[args.conflicts] is not None}}}
        if category == 'decision' and not args.use_suggested and not change.get('new'):
            continue
        selected.append(change)
    if not selected:
        raise SystemExit('Nothing selected to apply with these options.')
    apply_set = folder / 'apply-set.json'
    apply_set.write_text(json.dumps({**plan, 'changes': selected}, ensure_ascii=False, default=str))
    path = apply_set
    extra = ['use-suggested'] if args.use_suggested else []
    results = {'selected': len(selected)}
    server = Server(f"plan-{plan['id']}")
    remote_plan = server.put(path, 'plan.json')
    remote_receipt = f'{server.workdir}/receipt-server.json'
    # Dry run on both environments first: any error or stale item stops before anything is written.
    rehearsal = {'server': json.loads(server.wp_eval('apply.php', remote_plan, 'server', remote_receipt, *extra, 'dry-run').strip().splitlines()[-1]),
                 'local': json.loads(Local().wp_eval('apply.php', path, 'local', folder / 'receipt-local.json', *extra, 'dry-run').strip().splitlines()[-1])}
    if any(r['skipped'] for r in rehearsal.values()) and not args.allow_skips:
        raise SystemExit('Dry run found items that changed or are missing since planning; nothing was written. '
                         'Re-plan, or re-run with --allow-skips to apply the rest.\n' + json.dumps(rehearsal, ensure_ascii=False, indent=1))
    # Production first: if the server step fails, local is left unchanged and nothing diverges further.
    results['server'] = json.loads(server.wp_eval('apply.php', remote_plan, 'server', remote_receipt, *extra).strip().splitlines()[-1])
    server.get(remote_receipt, folder / 'receipt-server.json')
    results['local'] = json.loads(Local().wp_eval('apply.php', path, 'local', folder / 'receipt-local.json', *extra).strip().splitlines()[-1])
    if plan.get('workbook'):
        state = load_state()
        state['previous_baseline'] = state.get('baseline_workbook', plan.get('baseline'))
        state['baseline_workbook'] = plan['workbook']
        save_state(state)
    (folder / 'APPLIED.json').write_text(json.dumps({'plan': plan['id'], 'applied_at': now(), 'server_receipt': remote_receipt,
                                                     'results': results, 'use_suggested': args.use_suggested}, indent=1))
    print(json.dumps(results))


def cmd_rollback(args):
    folder = args.plan_dir.resolve()
    applied = json.loads((folder / 'APPLIED.json').read_text())
    # The server keeps nothing between runs: send the local copy of its receipt and fetch it back.
    server = Server(f"plan-{applied['plan']}")
    remote = server.put(folder / 'receipt-server.json', 'receipt-server.json')
    print(server.wp_eval('rollback.php', remote).strip())
    server.get(remote, folder / 'receipt-server.json')
    print(Local().wp_eval('rollback.php', folder / 'receipt-local.json').strip())
    plan = json.loads((folder / 'plan.json').read_text())
    state = load_state()
    if plan.get('workbook') and state.get('baseline_workbook') == plan['workbook']:
        state['baseline_workbook'] = state.pop('previous_baseline', None)
        save_state({k: v for k, v in state.items() if v})
    (folder / 'APPLIED.json').rename(folder / f'ROLLED-BACK-{datetime.now():%Y%m%d%H%M%S}.json')


def cmd_rename_option(args):
    code = hashlib.sha256(json.dumps([args.key, args.attribute, args.old, args.new], ensure_ascii=False).encode()).hexdigest()[:8]
    if args.confirm != code:
        print(json.dumps({'rename': [args.key, args.attribute, args.old, args.new], 'code': code}, ensure_ascii=False))
        return
    folder = BASE / 'renames' / f'{datetime.now():%Y%m%d-%H%M%S}-{code}'
    folder.mkdir(parents=True)
    server, local = Server(f'rename-{code}'), Local()
    remote_receipt = f'{server.workdir}/receipt-server.json'
    params = [args.key, args.attribute, args.old, args.new]
    rehearsal = {env.name: json.loads(env.wp_eval('rename_option.php', *params, receipt, 'dry-run').strip().splitlines()[-1])
                 for env, receipt in ((server, remote_receipt), (local, folder / 'receipt-local.json'))}
    results = {'server': json.loads(server.wp_eval('rename_option.php', *params, remote_receipt).strip().splitlines()[-1])}
    server.get(remote_receipt, folder / 'receipt-server.json')
    results['local'] = json.loads(local.wp_eval('rename_option.php', *params, folder / 'receipt-local.json').strip().splitlines()[-1])
    print(json.dumps({'dry_run': rehearsal, 'applied': results}, ensure_ascii=False))


def cmd_addons_plan(args):
    from addons import plan, report
    from workbook import load
    products = plan(Server('plans').export(), json.loads(args.ai.read_text()), load(args.workbook))
    body = {'source': f'add-on migration from {args.workbook.name}', 'products': products}
    body['id'] = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:8]
    folder = BASE / f"addons-{datetime.now():%Y%m%d-%H%M%S}"
    folder.mkdir(parents=True)
    (folder / 'addons-plan.json').write_text(json.dumps(body, ensure_ascii=False, indent=1))
    report(products, body['id'], folder / 'REPORT.md')
    print(json.dumps({'code': body['id'], 'plan': str(folder / 'addons-plan.json'), 'products': len(products),
                      'variations_before': sum(p['variations_before'] for p in products),
                      'variations_after': sum(p['variations_after'] for p in products),
                      'issues': [i for p in products for i in p['issues']]}, ensure_ascii=False))


def cmd_addons_migrate(args):
    path = args.plan.resolve()
    body = json.loads(path.read_text())
    check = {k: v for k, v in body.items() if k != 'id'}
    if args.confirm != body['id'] or hashlib.sha256(json.dumps(check, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:8] != body['id']:
        raise SystemExit('Confirmation code does not match this add-on plan.')
    folder = path.parent
    if (folder / 'receipt-server.json').exists():
        raise SystemExit('Already migrated (receipt exists).')
    server, local = Server(f"addons-{body['id']}"), Local()
    remote_plan = server.put(path, 'addons-plan.json')
    remote_receipt = f'{server.workdir}/receipt-server.json'
    rehearsal = {'server': server.wp_eval('addons_migrate.php', remote_plan, remote_receipt, 'dry-run').strip().splitlines()[-1],
                 'local': local.wp_eval('addons_migrate.php', path, folder / 'receipt-local.json', 'dry-run').strip().splitlines()[-1]}
    if any(json.loads(r)['refused'] for r in rehearsal.values()):
        raise SystemExit('Dry run refused some products; nothing was changed.\n' + json.dumps(rehearsal, ensure_ascii=False, indent=1))
    # Variations are deleted, so both databases are backed up first.
    stamp = datetime.now().strftime('%Y%m%dT%H%M%S')
    # Owner-only local files; keep the 5 newest dumps.
    keep = "ls -1t *.sql.gz 2>/dev/null | tail -n +6 | xargs -r rm -f --"
    # Production backups go to Google Drive only, never onto the server (owner decision 2026-10-17).
    drive = subprocess.run([str(HERE.parents[1] / 'deploy/drive-backup.sh'), 'backup', 'before-addons'],
                           check=True, capture_output=True, text=True).stdout.strip()
    backups = HERE.parents[1] / '.agents/backups/db'
    backups.mkdir(parents=True, exist_ok=True)
    subprocess.run(f"umask 077 && wp --path={HERE.parents[1] / 'wp'} db export - | gzip -9 > {backups / f'before-addons-{stamp}.sql.gz'} "
                   f"&& cd {backups} && {keep}", shell=True, check=True)
    results = {'server': server.wp_eval('addons_migrate.php', remote_plan, remote_receipt).strip().splitlines()[-1]}
    server.get(remote_receipt, folder / 'receipt-server.json')
    results['local'] = local.wp_eval('addons_migrate.php', path, folder / 'receipt-local.json').strip().splitlines()[-1]
    print(json.dumps({'backups': f'server: Google Drive {drive}; local: .agents/backups/db/before-addons-{stamp}.sql.gz',
                      'dry_run': rehearsal, 'applied': results}, ensure_ascii=False))


REQUIRED = ('source_id', 'name', 'type', 'categories', 'attributes', 'variants')


def cmd_new_prepare(args):
    """Turn an agent-written spec into a bundle the CatalogImporter can run identically on both sides."""
    from PIL import Image
    spec = json.loads(args.spec.read_text())
    bundle = args.spec.resolve().parent / 'bundle'
    if bundle.exists():
        shutil.rmtree(bundle)
    (bundle / 'media').mkdir(parents=True)
    images = {}
    for name, image in spec.get('images', {}).items():
        with Image.open(image['path']) as source:
            source.thumbnail((1200, 1200))  # Same policy as the original import: WebP, 1200 px, q82.
            target = bundle / 'media' / 'staging.webp'
            source.convert('RGBA' if source.mode in ('RGBA', 'LA', 'P') else 'RGB').save(target, 'WEBP', quality=82)
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        target.rename(bundle / 'media' / f'{digest}.webp')
        images[name] = {'file': f'{digest}.webp', 'sha256': digest, 'kind': 'image', 'source': image['path']}
    products = []
    for product in spec['products']:
        missing = [k for k in REQUIRED if k not in product]
        if missing:
            raise SystemExit(f"{product.get('source_id', '?')}: missing {missing}")
        sid = product['source_id']
        product.setdefault('sku', f'VD-{sid}')
        product.setdefault('description_html', '')
        for key, default in (('source_dimensions_text', []), ('supplier_documents', []), ('packaging_evidence', []),
                             ('warnings', []), ('price_evidence', {'workbook': '', 'sheet': '', 'rows': [], 'cells': []})):
            product.setdefault(key, default)
        for number, variant in enumerate(product['variants'], 1):
            variant.setdefault('source_variant', str(number))
            variant.setdefault('sku', f"VD-{sid}-{variant['source_variant']}")
            for key, default in (('source_record', 0), ('supplier_sku', ''), ('description_html', ''), ('source_fields', {}), ('images', [])):
                variant.setdefault(key, default)
            unknown = [i for i in variant['images'] if i not in images]
            if unknown:
                raise SystemExit(f'{sid}/{variant["source_variant"]}: unknown images {unknown}')
            pricing = variant.setdefault('pricing', {})
            for field, ceiling in (('regular_price', True), ('cost', False)):
                value = pricing.get(field)
                pricing[field] = price(Decimal(str(value)), ceiling) if value not in (None, '') else None
            pricing.setdefault('mode', 'supplier-update'), pricing.setdefault('evidence_cells', []), pricing.setdefault('review_notes', [])
        products.append(product)
    body = {'source': spec.get('source', ''), 'products': products, 'images': images}
    body['id'] = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:8]
    (bundle / 'spec.json').write_text(json.dumps(body, ensure_ascii=False, indent=1))
    print(json.dumps({'bundle': str(bundle), 'code': body['id'], 'products': [p['name'] for p in products],
                      'variations': sum(len(p['variants']) for p in products), 'images': len(images)}, ensure_ascii=False))


def cmd_new_create(args):
    bundle = args.bundle.resolve()
    spec = json.loads((bundle / 'spec.json').read_text())
    if args.confirm != spec['id']:
        raise SystemExit('Confirmation code does not match this bundle.')
    Local().wp_eval('products.php', 'create', bundle, bundle / 'receipt-local.json')
    server = Server(f"new-{spec['id']}")
    remote = server.put(bundle, 'bundle')
    server.wp_eval('products.php', 'create', remote, f'{remote}/receipt-server.json')
    server.get(f'{remote}/receipt-server.json', bundle / 'receipt-server.json')
    print(json.dumps({'drafts': [f"product:{p['source_id']}" for p in spec['products']],
                      'next': 'owner reviews the drafts, then: supplier.py new publish <keys>'}))


def cmd_new_publish(args):
    code = hashlib.sha256(json.dumps(sorted(args.keys)).encode()).hexdigest()[:8]
    if args.confirm != code:
        print(json.dumps({'publish': sorted(args.keys), 'code': code,
                          'confirm_with': f'supplier.py new publish {" ".join(args.keys)} --confirm {code}'}, ensure_ascii=False))
        return
    folder = BASE / 'published' / f'{datetime.now():%Y%m%d-%H%M%S}-{code}'
    folder.mkdir(parents=True)
    (folder / 'keys.json').write_text(json.dumps(sorted(args.keys)))
    server = Server(f'publish-{code}')
    remote = server.put(folder / 'keys.json', 'keys.json')
    results = {'server': server.wp_eval('products.php', 'publish', remote, f'{server.workdir}/receipt.json').strip()}
    server.get(f'{server.workdir}/receipt.json', folder / 'receipt-server.json')
    results |= {
               'local': Local().wp_eval('products.php', 'publish', folder / 'keys.json', folder / 'receipt-local.json').strip()}
    print(json.dumps(results, ensure_ascii=False))


def main():
    if sys.argv[1:2] == ['plan']:  # Pass the rest through to plan.py unchanged.
        print(json.dumps(run_plan(*sys.argv[2:]), ensure_ascii=False))
        return
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest='command', required=True)
    mail = sub.add_parser('mail')
    mail.add_argument('--days', type=int, default=14)
    mail.add_argument('--message', help='re-collect this Gmail message ID even if already processed')
    sub.add_parser('catalog').add_argument('--search')
    sub.add_parser('ai-pack').add_argument('workbook', type=Path)
    addons_plan = sub.add_parser('addons-plan')
    addons_plan.add_argument('--ai', type=Path, required=True)
    addons_plan.add_argument('--workbook', type=Path, required=True)
    addons_migrate = sub.add_parser('addons-migrate')
    addons_migrate.add_argument('plan', type=Path)
    addons_migrate.add_argument('--confirm', required=True)
    rename = sub.add_parser('rename-option')
    for name in ('key', 'attribute', 'old', 'new'):
        rename.add_argument(name)
    rename.add_argument('--confirm')
    sub.add_parser('plan', help='see plan.py --help')
    apply = sub.add_parser('apply')
    apply.add_argument('plan', type=Path)
    apply.add_argument('--confirm', required=True)
    apply.add_argument('--use-suggested', action='store_true', help='also apply suggested selling prices (Decision group)')
    apply.add_argument('--include-check', action='store_true', help='also apply the Check group (unusual / single reading)')
    apply.add_argument('--conflicts', choices=['ai', 'script'], help='also apply Conflicts using this reading')
    apply.add_argument('--allow-skips', action='store_true', help='apply even if the dry run skipped some items')
    sub.add_parser('rollback').add_argument('plan_dir', type=Path)
    new = sub.add_parser('new').add_subparsers(dest='new_command', required=True)
    new.add_parser('prepare').add_argument('spec', type=Path)
    create = new.add_parser('create')
    create.add_argument('bundle', type=Path)
    create.add_argument('--confirm', required=True)
    publish = new.add_parser('publish')
    publish.add_argument('keys', nargs='+')
    publish.add_argument('--confirm')
    args = parser.parse_args()
    handler = {'mail': cmd_mail, 'catalog': cmd_catalog, 'ai-pack': cmd_ai_pack, 'rename-option': cmd_rename_option, 'addons-plan': cmd_addons_plan, 'addons-migrate': cmd_addons_migrate, 'apply': cmd_apply, 'rollback': cmd_rollback}.get(args.command) or \
        {'prepare': cmd_new_prepare, 'create': cmd_new_create, 'publish': cmd_new_publish}[args.new_command]
    handler(args)


if __name__ == '__main__':
    main()
