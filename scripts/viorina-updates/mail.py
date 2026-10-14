"""Collect new Viorina Deko emails over IMAP (read-only) into private inbox folders.

Credentials: GMAIL_APP_PASSWORD (a Google app password) and optional GMAIL_IMAP_USER (default
tunca.development@gmail.com) in the project's wp/.env (or /home/strangedenial/.codex/.env). babykangaroomebel@gmail.com
forwards Viorina mail to that mailbox. Messages are fetched with BODY.PEEK, so nothing is
marked as read. Each new message becomes .agents/artifacts/viorina-updates/inbox/<date>_<id>/
with message.eml, body.txt, attachments/ and linked price lists.
"""
import email
import html
import imaplib
import json
import re
from datetime import datetime, timezone
from email.header import decode_header, make_header
from email.utils import parsedate_to_datetime
from pathlib import Path

from fetch import BASE, download, file_id, load_state, save_state

ENV_FILES = (BASE.parents[2] / 'wp/.env', Path('/home/strangedenial/.codex/.env'))
SENDERS = ('logist@viorinadeko.com', 'vd@viorinadeko.com', 'workviorina@gmail.com')
FORWARDER = 'babykangaroomebel@gmail.com'
QUERY = ('newer_than:{days}d (from:(' + ' OR '.join(SENDERS) + f') OR (from:{FORWARDER} '
         '(viorinadeko OR workviorina OR "Viorina Deko")))')
SPREADSHEET = re.compile(r'\.(xlsx|xlsm)$', re.I)


def credentials():
    values = {}
    for env_file in reversed(ENV_FILES):  # The project file wins.
        if env_file.exists():
            for line in env_file.read_text().splitlines():
                key, sep, value = line.partition('=')
                if sep and value.strip():
                    values[key.strip()] = value.strip().strip('"\'')
    password = values.get('GMAIL_APP_PASSWORD', '').replace(' ', '')
    if not password:
        raise SystemExit('GMAIL_APP_PASSWORD is missing in wp/.env (create a Google app password).')
    return values.get('GMAIL_IMAP_USER', 'tunca.development@gmail.com'), password


def text(value):
    return str(make_header(decode_header(value or '')))


def body_text(message):
    plain, rich = [], []
    for part in message.walk():
        if part.get_content_maintype() == 'multipart' or part.get_filename():
            continue
        payload = part.get_payload(decode=True)
        if payload is None:
            continue
        decoded = payload.decode(part.get_content_charset() or 'utf-8', errors='replace')
        (plain if part.get_content_type() == 'text/plain' else rich if part.get_content_type() == 'text/html' else []).append(decoded)
    if plain:
        return '\n'.join(plain)
    # HTML-only mail: keep table cells and line breaks readable for price extraction.
    joined = re.sub(r'(?i)<br\s*/?>|</(p|div|tr|li|h\d)>', '\n', '\n'.join(rich))
    joined = re.sub(r'(?i)</t[dh]>', ' | ', joined)
    return html.unescape(re.sub(r'<[^>]+>', '', joined))


def safe_name(name):
    return re.sub(r'[^\w.\-]+', '_', name, flags=re.UNICODE).strip('_') or 'attachment'


def collect(days=14, only=None):
    """Collect unprocessed Viorina mail; `only` re-collects one Gmail message ID even if processed."""
    user, password = credentials()
    state = load_state()
    processed = state.setdefault('processed_messages', {})
    found = []
    with imaplib.IMAP4_SSL('imap.gmail.com') as imap:
        imap.login(user, password)
        imap.select('"[Gmail]/All Mail"', readonly=True)
        status, data = imap.uid('SEARCH', 'X-GM-RAW', '"' + QUERY.format(days=days).replace('"', '\\"') + '"')
        if status != 'OK':
            raise SystemExit('IMAP search failed')
        for uid in data[0].split():
            status, parts = imap.uid('FETCH', uid, '(X-GM-MSGID BODY.PEEK[])')
            meta, raw = parts[0][0].decode(), parts[0][1]
            gmail_id = format(int(re.search(r'X-GM-MSGID (\d+)', meta).group(1)), 'x')
            if (only and gmail_id != only) or (not only and gmail_id in processed):
                continue
            message = email.message_from_bytes(raw)
            sent = parsedate_to_datetime(message['Date']) if message['Date'] else datetime.now(timezone.utc)
            folder = BASE / 'inbox' / f'{sent:%Y-%m-%d}_{gmail_id}'
            (folder / 'attachments').mkdir(parents=True, exist_ok=True)
            (folder / 'message.eml').write_bytes(raw)
            body = body_text(message)
            (folder / 'body.txt').write_text(body)
            files = []
            for part in message.walk():
                if part.get_filename():
                    target = folder / 'attachments' / safe_name(text(part.get_filename()))
                    target.write_bytes(part.get_payload(decode=True) or b'')
                    files.append(str(target))
            links = sorted(set(re.findall(r'https://(?:docs|drive)\.google\.com/[^\s<>"\')\]]+', body)))
            linked = []
            for index, link in enumerate(links):
                try:
                    content, source = download(file_id(link))
                except SystemExit as error:  # Not public, or not a spreadsheet.
                    linked.append({'link': link, 'error': str(error)})
                    continue
                target = folder / f'linked-{index + 1}.xlsx'
                target.write_bytes(content)
                linked.append({'link': link, 'path': str(target), 'source': source})
            entry = {'id': gmail_id, 'folder': str(folder), 'date': sent.isoformat(), 'from': text(message['From']),
                     'subject': text(message['Subject']), 'attachments': files, 'linked': linked,
                     'spreadsheets': [f for f in files if SPREADSHEET.search(f)] + [l['path'] for l in linked if 'path' in l]}
            (folder / 'meta.json').write_text(json.dumps(entry, ensure_ascii=False, indent=1))
            processed[gmail_id] = {'folder': str(folder), 'collected_at': datetime.now(timezone.utc).isoformat(timespec='seconds')}
            found.append(entry)
    save_state(state)
    return found
