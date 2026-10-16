import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { classifyBot } from '@/lib/bots';
import { recordBotVisit } from '@/lib/bot-tracking';

/**
 * Counts visits of search engines, AI crawlers and link previews per page («Боти та AI» in Product Analytics).
 * Only pages and machine-readable files: assets, media and API calls are excluded by the matcher. The response is
 * never changed or delayed; the count is sent after it.
 */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  const bot = classifyBot(request.headers.get('user-agent') ?? '');
  if (bot) event.waitUntil(recordBotVisit({ ...bot, path: request.nextUrl.pathname.slice(0, 190) }));
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/|api/|media/|fonts/|images/|favicon.ico).*)'],
};
