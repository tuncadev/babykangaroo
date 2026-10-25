import { promises as dns } from 'node:dns';
import { isIP } from 'node:net';
import type { Verification } from './bots';

/**
 * Checks whether a request claiming to be a bot really comes from that bot's owner:
 *   verified: IP inside the owner's published ranges, or forward-confirmed reverse DNS on the owner's domain;
 *   spoofed:  a check was possible and failed (e.g. "GPTBot" from a random server);
 *   claimed:  the owner publishes no way to check, or the check could not run (list or DNS unreachable).
 * The IP is kept in memory only (results cached per IP for a day); a spoofed bot's IP is written to the security log
 * (lib/security-log.ts, owner decision 2026-10-25).
 */
export type BotStatus = 'verified' | 'spoofed' | 'claimed';

const DAY = 86_400_000;
const PRIVATE = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|::1$|f[cd][0-9a-f]{2}:|fe80:|::ffff:127\.)/i;

/** The client address added by our own proxies: the right-most public X-Forwarded-For entry (left entries can be forged). */
export function clientAddress(headers: Headers): string {
  const chain = (headers.get('x-forwarded-for') ?? '').split(',').map((part) => part.trim().replace(/^::ffff:/, '')).filter((part) => isIP(part));
  for (let i = chain.length - 1; i >= 0; i--) if (!PRIVATE.test(chain[i])) return chain[i];
  const real = headers.get('x-real-ip')?.trim().replace(/^::ffff:/, '') ?? '';
  return isIP(real) && !PRIVATE.test(real) ? real : '';
}

function toBigInt(ip: string): { value: bigint; bits: number } | null {
  if (isIP(ip) === 4) return { value: ip.split('.').reduce((acc, part) => (acc << BigInt(8)) + BigInt(Number(part)), BigInt(0)), bits: 32 };
  if (isIP(ip) !== 6 || ip.includes('.')) return null;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail === undefined ? null : tail ? tail.split(':') : [];
  const groups = right === null ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right];
  if (groups.length !== 8) return null;
  return { value: groups.reduce((acc, part) => (acc << BigInt(16)) + BigInt(parseInt(part || '0', 16)), BigInt(0)), bits: 128 };
}

function inPrefix(ip: string, prefix: string): boolean {
  const [network, length] = prefix.split('/');
  const a = toBigInt(ip), b = toBigInt(network);
  if (!a || !b || a.bits !== b.bits) return false;
  const shift = BigInt(a.bits - Number(length ?? a.bits));
  return a.value >> shift === b.value >> shift;
}

const lists = new Map<string, { prefixes: string[]; at: number }>();
const loading = new Map<string, Promise<string[] | null>>();

/** A published range list (Google/Bing/OpenAI/Perplexity/Apple JSON: prefixes[].ipv4Prefix|ipv6Prefix). */
async function rangeList(url: string): Promise<string[] | null> {
  const cached = lists.get(url);
  if (cached && Date.now() - cached.at < DAY) return cached.prefixes;
  if (!loading.has(url)) {
    loading.set(url, (async () => {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
        if (!response.ok) throw new Error(String(response.status));
        const found: string[] = [];
        const walk = (node: unknown) => {
          if (Array.isArray(node)) node.forEach(walk);
          else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) {
            if ((key === 'ipv4Prefix' || key === 'ipv6Prefix') && typeof value === 'string') found.push(value); else walk(value);
          }
        };
        walk(await response.json());
        if (!found.length) throw new Error('empty');
        lists.set(url, { prefixes: found, at: Date.now() });
        return found;
      } catch {
        return cached?.prefixes ?? null;
      } finally {
        loading.delete(url);
      }
    })());
  }
  return loading.get(url)!;
}

async function reverseConfirmed(ip: string, suffixes: string[]): Promise<boolean | null> {
  try {
    const names = await Promise.race([dns.reverse(ip), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))]);
    const name = names.find((host) => suffixes.some((suffix) => host.toLowerCase().endsWith(suffix)));
    if (!name) return false;
    const forward = isIP(ip) === 6 ? await dns.resolve6(name) : await dns.resolve4(name);
    return forward.includes(ip);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException)?.code;
    return code === 'ENOTFOUND' || code === 'ENODATA' ? false : null;
  }
}

const results = new Map<string, { status: BotStatus; at: number }>();

export async function verifyBot(ip: string, bot: string, verify: Verification): Promise<BotStatus> {
  if (!verify.ranges?.length && !verify.rdns?.length) return 'claimed';
  if (!ip) return 'claimed';
  const key = `${bot}|${ip}`;
  const cached = results.get(key);
  if (cached && Date.now() - cached.at < DAY) return cached.status;
  let status: BotStatus = 'claimed';
  let checked = false;
  if (verify.ranges?.length) {
    const prefixes = (await Promise.all(verify.ranges.map(rangeList))).filter((list): list is string[] => list !== null);
    if (prefixes.length) { checked = true; if (prefixes.flat().some((prefix) => inPrefix(ip, prefix))) status = 'verified'; }
  }
  if (status !== 'verified' && verify.rdns?.length) {
    const confirmed = await reverseConfirmed(ip, verify.rdns);
    if (confirmed !== null) { checked = true; if (confirmed) status = 'verified'; }
  }
  if (status !== 'verified' && checked) status = 'spoofed';
  if (results.size > 5000) results.clear();
  results.set(key, { status, at: Date.now() });
  return status;
}
