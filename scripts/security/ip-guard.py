#!/usr/bin/env python3
"""Suspicious-IP review for babykangaroo.shop (owner decision 2026-10-25), used by the twice-daily security agent.

    ip-guard.py report              new security-log events since the last report, grouped per IP, as JSON
    ip-guard.py block IP --days N --reason TEXT
    ip-guard.py unblock IP
    ip-guard.py list                current blocklist
    ip-guard.py prune               drop expired blocks and log lines older than 30 days

The storefront (next/lib/security-log.ts) writes only suspicious requests (secret/exploit probes, crawlers that fail
their owner's IP check) to shared/logs/security.log and refuses IPs in shared/blocked-ips.txt (re-read every 30 s).
Search engines that verify by forward-confirmed reverse DNS (Google, Bing, Apple, Yandex, Baidu) are never blocked.
Reads and writes the server over `ssh babykangaroo`; files are sent on stdin, never as command arguments.
"""
import argparse
import ipaddress
import json
import socket
import subprocess
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOST = 'babykangaroo'
SHARED = '/home/citymody/babykangaroo.shop/shared'
LOG = f'{SHARED}/logs/security.log'
BLOCKLIST = f'{SHARED}/blocked-ips.txt'
STATE = Path(__file__).resolve().parents[2] / '.agents/security/state.json'
RETENTION = timedelta(days=30)
SEARCH_DNS = ('.googlebot.com', '.google.com', '.googleusercontent.com', '.search.msn.com', '.applebot.apple.com',
              '.yandex.ru', '.yandex.net', '.yandex.com', '.baidu.com', '.baidu.jp')


def ssh(command: str, data: str | None = None) -> str:
    result = subprocess.run(['ssh', HOST, command], input=data, capture_output=True, text=True, timeout=60)
    if result.returncode != 0:
        raise SystemExit(f'ssh failed: {result.stderr.strip()[-300:]}')
    return result.stdout


def now() -> datetime:
    return datetime.now(timezone.utc)


def read_log() -> list[dict]:
    events = []
    for line in ssh(f'cat {LOG}.1 {LOG} 2>/dev/null || true').splitlines():
        try:
            events.append(json.loads(line))
        except ValueError:
            continue
    return events


def read_blocklist() -> list[list[str]]:
    rows = []
    for line in ssh(f'cat {BLOCKLIST} 2>/dev/null || true').splitlines():
        parts = line.strip().split(maxsplit=2)
        if parts and not parts[0].startswith('#'):
            rows.append(parts + [''] * (3 - len(parts)))
    return rows


def write_blocklist(rows: list[list[str]]):
    text = '# ip until(UTC) reason — written by scripts/security/ip-guard.py\n' + ''.join(f'{ip} {until} {reason}\n' for ip, until, reason in rows)
    ssh(f'umask 077; cat > {BLOCKLIST}.tmp && mv -f {BLOCKLIST}.tmp {BLOCKLIST}', text)


def search_engine(ip: str) -> str:
    """Forward-confirmed reverse DNS on a search engine's domain, or ''."""
    try:
        host = socket.gethostbyaddr(ip)[0].lower()
        if host.endswith(SEARCH_DNS) and ip in {info[4][0] for info in socket.getaddrinfo(host, None)}:
            return host
    except (OSError, UnicodeError):
        pass
    return ''


def reverse(ip: str) -> str:
    try:
        return socket.gethostbyaddr(ip)[0]
    except (OSError, UnicodeError):
        return ''


def report(_):
    state = json.loads(STATE.read_text()) if STATE.exists() else {}
    since = state.get('last_report', '1970-01-01T00:00:00+00:00')
    events = [event for event in read_log() if event.get('at', '') > since]
    blocked = {row[0]: row for row in read_blocklist()}
    groups: dict[str, dict] = defaultdict(lambda: {'requests': 0, 'types': defaultdict(int), 'details': defaultdict(int), 'paths': [], 'agents': set(), 'first': '', 'last': ''})
    for event in events:
        group = groups[event['ip']]
        group['requests'] += 1
        group['types'][event['type']] += 1
        group['details'][event['detail']] += 1
        if event['path'] not in group['paths'] and len(group['paths']) < 12:
            group['paths'].append(event['path'])
        group['agents'].add(event.get('agent', '')[:120])
        group['first'] = group['first'] or event['at']
        group['last'] = event['at']
    out = []
    for ip, group in sorted(groups.items(), key=lambda item: -item[1]['requests']):
        engine = search_engine(ip)
        out.append({'ip': ip, 'requests': group['requests'], 'types': dict(group['types']), 'details': dict(group['details']),
                    'paths': group['paths'], 'agents': sorted(group['agents'])[:5], 'first': group['first'], 'last': group['last'],
                    'reverse_dns': reverse(ip), 'verified_search_engine': engine, 'already_blocked_until': blocked.get(ip, [None, None])[1]})
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps({**state, 'last_report': now().isoformat()}, indent=1))
    print(json.dumps({'since': since, 'events': len(events), 'ips': out, 'blocklist_size': len(blocked)}, ensure_ascii=False, indent=1))


def block(args):
    ip = str(ipaddress.ip_address(args.ip))
    if ipaddress.ip_address(ip).is_private or ipaddress.ip_address(ip).is_loopback:
        raise SystemExit(f'refused: {ip} is a private address')
    engine = search_engine(ip)
    if engine:
        raise SystemExit(f'refused: {ip} is a verified search engine ({engine})')
    if not 1 <= args.days <= 365:
        raise SystemExit('refused: --days must be 1..365')
    reason = ' '.join(args.reason.split())[:200]
    until = (now() + timedelta(days=args.days)).strftime('%Y-%m-%dT%H:%M:%SZ')
    rows = [row for row in read_blocklist() if row[0] != ip] + [[ip, until, reason]]
    write_blocklist(rows)
    print(json.dumps({'blocked': ip, 'until': until, 'reason': reason}, ensure_ascii=False))


def unblock(args):
    rows = read_blocklist()
    kept = [row for row in rows if row[0] != args.ip]
    write_blocklist(kept)
    print(json.dumps({'unblocked': args.ip, 'was_listed': len(kept) != len(rows)}))


def list_(_):
    print(json.dumps([{'ip': ip, 'until': until, 'reason': reason} for ip, until, reason in read_blocklist()], ensure_ascii=False, indent=1))


def prune(_):
    stamp = now().strftime('%Y-%m-%dT%H:%M:%SZ')
    rows = read_blocklist()
    kept = [row for row in rows if row[1] > stamp]
    write_blocklist(kept)
    cutoff = (now() - RETENTION).isoformat()
    lines = [json.dumps(event, ensure_ascii=False) for event in read_log() if event.get('at', '') >= cutoff]
    ssh(f'umask 077; mkdir -p {SHARED}/logs; cat > {LOG}.tmp && mv -f {LOG}.tmp {LOG} && rm -f {LOG}.1', ''.join(f'{line}\n' for line in lines))
    print(json.dumps({'expired_blocks_removed': len(rows) - len(kept), 'log_events_kept': len(lines)}))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('report').set_defaults(run=report)
    command = commands.add_parser('block')
    command.add_argument('ip')
    command.add_argument('--days', type=int, required=True)
    command.add_argument('--reason', required=True)
    command.set_defaults(run=block)
    command = commands.add_parser('unblock')
    command.add_argument('ip')
    command.set_defaults(run=unblock)
    commands.add_parser('list').set_defaults(run=list_)
    commands.add_parser('prune').set_defaults(run=prune)
    args = parser.parse_args()
    args.run(args)


if __name__ == '__main__':
    sys.exit(main())
