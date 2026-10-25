import { appendFile, mkdir, readFile, rename, stat } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * Suspicious requests and the IP blocklist (owner decision 2026-10-25). Only requests that hunt for secrets or
 * server software (lib/probes.ts) and crawlers that fail their owner's IP check are written, with their IP, to
 * STOREFRONT_SECURITY_LOG (JSON lines; production shared/logs/security.log). Normal visits are never logged.
 * The twice-daily security agent (scripts/security/ip-guard.py) reads the log, decides and writes
 * STOREFRONT_BLOCKLIST (production shared/blocked-ips.txt): one `<ip> <until ISO time> <reason>` per line.
 */
const MAX_BYTES = 5 * 1024 * 1024;
const RELOAD_MS = 30_000;
let queue: Promise<void> = Promise.resolve();

export type SecurityEvent = { type: 'probe' | 'spoofed'; ip: string; path: string; detail: string; agent: string };

/** Never throws and never delays the response. */
export function logSecurity(event: SecurityEvent): void {
  const file = process.env.STOREFRONT_SECURITY_LOG;
  if (!file || !event.ip) return;
  const line = JSON.stringify({ at: new Date().toISOString(), ...event, path: event.path.slice(0, 190), agent: event.agent.slice(0, 200) });
  queue = queue.then(async () => {
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    if (await stat(file).then((info) => info.size, () => 0) > MAX_BYTES) await rename(file, `${file}.1`);
    await appendFile(file, `${line}\n`, { mode: 0o600 });
  }).catch(() => {});
}

let blocked = new Map<string, number>();
let loadedAt = 0;
let loading: Promise<void> | null = null;

async function load(file: string) {
  try {
    const next = new Map<string, number>();
    for (const line of (await readFile(file, 'utf8')).split('\n')) {
      const [ip, until] = line.trim().split(/\s+/);
      if (!ip || ip.startsWith('#')) continue;
      const end = Date.parse(until ?? '');
      next.set(ip, Number.isFinite(end) ? end : Infinity);
    }
    blocked = next;
  } catch { /* no file yet: nothing blocked */ }
  loadedAt = Date.now();
}

/** Whether the IP is on the blocklist and its block has not expired. The file is re-read at most every 30 s. */
export async function isBlocked(ip: string): Promise<boolean> {
  const file = process.env.STOREFRONT_BLOCKLIST;
  if (!file || !ip) return false;
  if (Date.now() - loadedAt > RELOAD_MS) await (loading ??= load(file).finally(() => { loading = null; }));
  const until = blocked.get(ip);
  return until !== undefined && until > Date.now();
}
