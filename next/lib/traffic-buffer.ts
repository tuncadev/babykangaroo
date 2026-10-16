import { createHmac } from 'node:crypto';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';

/**
 * Bot and probe hits are summed in memory and sent to WordPress (POST babykangaroo/v1/traffic, signed with the
 * preview secret) at most once a minute, so a crawl burst never turns into a burst of WordPress requests.
 * A restart loses at most one minute of counts.
 */
export type BotRow = { kind: 'bot'; group: string; source: string; status: string; path: string };
export type ProbeRow = { kind: 'probe'; pattern: string; path: string; claimed: string };
type Row = BotRow | ProbeRow;

const FLUSH_MS = 60_000;
const MAX_ROWS = 400;
const rows = new Map<string, Row & { hits: number }>();
let timer: ReturnType<typeof setTimeout> | null = null;

export function countHit(row: Row) {
  const key = JSON.stringify(row);
  const existing = rows.get(key);
  if (existing) existing.hits++;
  else if (rows.size < MAX_ROWS * 2) rows.set(key, { ...row, hits: 1 });
  if (rows.size >= MAX_ROWS) void flush();
  else if (!timer) { timer = setTimeout(() => void flush(), FLUSH_MS); timer.unref?.(); }
}

async function flush() {
  if (timer) { clearTimeout(timer); timer = null; }
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  const batch = [...rows.values()].slice(0, MAX_ROWS);
  rows.clear();
  if (!secret || !batch.length) return;
  const body = JSON.stringify({ rows: batch });
  try {
    await fetch(wordpressRestUrl('/babykangaroo/v1/traffic'), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(5000),
      headers: wordpressHeaders({ 'Content-Type': 'application/json', 'X-BabyKangaroo-Signature': createHmac('sha256', secret).update(body).digest('hex') }),
    });
  } catch {
    // Statistics are best effort.
  }
}
