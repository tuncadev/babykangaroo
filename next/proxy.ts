import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { classifyBot } from '@/lib/bots';
import { clientAddress, verifyBot } from '@/lib/bot-verify';
import { probeOf } from '@/lib/probes';
import { countHit } from '@/lib/traffic-buffer';

/**
 * Front door of the storefront:
 *  - secret and exploit probes (.env, wp-config, .git, *.php…) get a bare 404 and are counted for «Безпека»;
 *  - bots are recognised by user agent, then verified against their owner's IP ranges or DNS (lib/bot-verify.ts)
 *    after the response, so a forged "GPTBot" is counted as spoofed, not as an AI visit.
 * Human visits are counted by the browser beacon (/api/visit), never here. Responses are never delayed.
 */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  const path = request.nextUrl.pathname.slice(0, 190);
  const agent = request.headers.get('user-agent') ?? '';
  const bot = classifyBot(agent);
  const probe = probeOf(path);
  if (probe) {
    countHit({ kind: 'probe', pattern: probe, path, claimed: bot?.bot ?? '' });
    return new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (bot) {
    const ip = clientAddress(request.headers);
    event.waitUntil(verifyBot(ip, bot.bot, bot.verify).then((status) => countHit({ kind: 'bot', group: bot.group, source: bot.bot, status, path })));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/|api/|media/|fonts/|images/|icons/|favicon.ico|icon.svg|apple-icon.png).*)'],
};
