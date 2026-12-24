import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { classifyBot } from '@/lib/bots';
import { clientAddress, verifyBot } from '@/lib/bot-verify';
import { probeOf } from '@/lib/probes';
import { countHit } from '@/lib/traffic-buffer';
import { isBlocked, logSecurity } from '@/lib/security-log';
import { requestedVariant, matchingVariantPath } from '@/lib/linked-variant';

/**
 * Front door of the storefront:
 *  - secret and exploit probes (.env, wp-config, .git, *.php…) get a bare 404 and are counted for «Безпека»;
 *  - bots are recognised by user agent, then verified against their owner's IP ranges or DNS (lib/bot-verify.ts)
 *    after the response, so a forged "GPTBot" is counted as spoofed, not as an AI visit;
 *  - probes and spoofed bots are also written with their IP to the security log, and IPs on the blocklist get 403
 *    (lib/security-log.ts; the twice-daily security agent decides the blocks).
 * Human visits are counted by the browser beacon (/api/visit), never here.
 */
export async function proxy(request: NextRequest, event: NextFetchEvent) {
  const path = request.nextUrl.pathname.slice(0, 190);
  const agent = request.headers.get('user-agent') ?? '';
  const ip = clientAddress(request.headers);
  if (await isBlocked(ip)) return new NextResponse('Forbidden', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  const bot = classifyBot(agent);
  // Classify the complete path; only the log/report value is truncated.
  const probe = probeOf(request.nextUrl.pathname);
  if (probe) {
    countHit({ kind: 'probe', pattern: probe, path, claimed: bot?.bot ?? '' });
    logSecurity({ type: 'probe', ip, path, detail: probe, agent });
    return new NextResponse('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  if (bot) {
    event.waitUntil(verifyBot(ip, bot.bot, bot.verify).then((status) => {
      countHit({ kind: 'bot', group: bot.group, source: bot.bot, status, path });
      if (status === 'spoofed') logSecurity({ type: 'spoofed', ip, path, detail: bot.bot, agent });
    }));
  }
  const directVariantPath = /^\/product\/[^/]+\/variant\/([^/]+)\/?$/.exec(request.nextUrl.pathname);
  if (directVariantPath && !matchingVariantPath(directVariantPath[1], request.nextUrl.searchParams.getAll('v'))) {
    return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (/^\/product\/[^/]+\/?$/.test(request.nextUrl.pathname)) {
    const selected = requestedVariant(request.nextUrl.searchParams.getAll('v'));
    if (selected === 'invalid') return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    if (selected !== null) {
      const target = request.nextUrl.clone();
      target.pathname = request.nextUrl.pathname.replace(/\/$/, '') + '/variant/' + selected;
      return NextResponse.rewrite(target);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/|api/|media/|fonts/|images/|icons/|favicon.ico|icon.svg|apple-icon.png).*)'],
};
