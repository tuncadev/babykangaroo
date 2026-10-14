#!/usr/bin/env python3
"""Download a Viorina price list shared as a Google Drive/Sheets link into a dated private folder.

Prints JSON with the saved path. Exit code 3 means the email was already processed.
"""
import argparse
import hashlib
import json
import re
import sys
import urllib.request
import zipfile
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.agents/artifacts/viorina-updates'
STATE = BASE / 'state.json'
PATTERNS = (r'docs\.google\.com/spreadsheets/d/([\w-]{20,})', r'drive\.google\.com/file/d/([\w-]{20,})',
            r'drive\.google\.com/open\?id=([\w-]{20,})')


def load_state():
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def save_state(state):
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=1))


def file_id(url):
    for pattern in PATTERNS:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    sys.exit(f'Unsupported price-list link: {url}')


def download(fid):
    # Uploaded .xlsx files download directly; native Google Sheets need the export endpoint.
    for url in (f'https://drive.usercontent.google.com/download?id={fid}&export=download&confirm=t',
                f'https://docs.google.com/spreadsheets/d/{fid}/export?format=xlsx'):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r:
                body = r.read(60 * 1024 * 1024)
        except OSError:
            continue
        if body[:2] == b'PK':
            return body, url
    sys.exit('The link did not return an .xlsx file (it may not be shared publicly). Save the attachment manually.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True, help='Price-list link from the email')
    parser.add_argument('--message-id', required=True, help='Gmail message ID, used to avoid processing twice')
    parser.add_argument('--effective', help='Price effective date from the email, YYYY-MM-DD')
    args = parser.parse_args()
    state = load_state()
    if args.message_id in state.get('processed_messages', {}):
        print(json.dumps({'already_processed': state['processed_messages'][args.message_id]}))
        sys.exit(3)
    body, source = download(file_id(args.url))
    folder = BASE / (args.effective or date.today().isoformat())
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / 'price-list.xlsx'
    digest = hashlib.sha256(body).hexdigest()
    if path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        path = folder / f'price-list-{digest[:8]}.xlsx'
    path.write_bytes(body)
    with zipfile.ZipFile(path) as archive:
        if 'xl/workbook.xml' not in archive.namelist():
            path.unlink()
            sys.exit('Downloaded file is not an Excel workbook.')
    record = {'path': str(path), 'sha256': digest, 'bytes': len(body), 'source': source, 'link': args.url,
              'fetched_at': datetime.now(timezone.utc).isoformat(timespec='seconds')}
    state.setdefault('processed_messages', {})[args.message_id] = record
    save_state(state)
    print(json.dumps(record, ensure_ascii=False))


if __name__ == '__main__':
    main()
