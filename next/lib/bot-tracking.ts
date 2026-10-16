import { createHmac } from 'node:crypto';
import type { BotGroup } from './bots';
import { wordpressHeaders, wordpressRestUrl } from './wordpress';

/** Best effort: one crawler visit to the insights plugin, signed like the popularity events (lib/tracking-server.ts). */
export async function recordBotVisit(visit: { bot: string; group: BotGroup; path: string }) {
  const secret = process.env.BABYKANGAROO_PREVIEW_SECRET;
  if (!secret) return;
  const body = JSON.stringify({ visits: [visit] });
  try {
    await fetch(wordpressRestUrl('/babykangaroo/v1/bots'), {
      method: 'POST', body, cache: 'no-store', signal: AbortSignal.timeout(3000),
      headers: wordpressHeaders({ 'Content-Type': 'application/json', 'X-BabyKangaroo-Signature': createHmac('sha256', secret).update(body).digest('hex') }),
    });
  } catch {
    // Statistics never affect the response.
  }
}
