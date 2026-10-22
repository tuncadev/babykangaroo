import 'server-only';
import { appendFile, mkdir, rename, stat } from 'node:fs/promises';
import { dirname } from 'node:path';

// Production runs as a panel-managed Node.js process without a readable stdout, so WordPress failures
// are also appended to STOREFRONT_ERROR_LOG (shared/logs/storefront-errors.log). Unset locally and in builds.
const MAX_BYTES = 1024 * 1024;
let queue: Promise<void> = Promise.resolve();

/** Short, single-line failure text: no URLs (they may carry credentials or tokens), no stack. */
export function failureText(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Request failed';
  // fetch() reports only "fetch failed"; the cause names the network reason (ECONNREFUSED, timeout, bad port).
  const reason = error instanceof Error && error.cause && typeof error.cause === 'object' ? (error.cause as { code?: unknown; message?: unknown }) : null;
  const cause = reason && (reason.code ?? reason.message) ? ` (${String(reason.code ?? reason.message)})` : '';
  return `${message}${cause}`.replace(/[a-z][a-z0-9+.-]*:\/\/\S+/gi, '[url]').replace(/\s+/g, ' ').trim().slice(0, 300);
}

/** Records one failure line. Never throws and never delays the response: the file write runs in the background. */
export function logFailure(source: string, error: unknown): void {
  try {
    const text = failureText(error);
    console.error(`BabyKangaroo ${source}:`, text);
    const line = `${new Date().toISOString()} ${source} ${text}`;
    const file = process.env.STOREFRONT_ERROR_LOG;
    if (!file) return;
    // Serialised so rotation and appends from concurrent requests do not interleave.
    queue = queue.then(() => append(file, `${line}\n`)).catch(() => {});
  } catch {}
}

async function append(file: string, line: string) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const size = await stat(file).then((info) => info.size, () => 0);
  if (size > MAX_BYTES) await rename(file, `${file}.1`);  // one old file is kept
  await appendFile(file, line, { mode: 0o600 });
}
