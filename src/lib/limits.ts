/**
 * Limits on what costs money. Kept in the KV store, because every serverless instance has its own memory.
 * Without KV (local dev) they are kept in memory. If KV fails these throw: better no persona than no limit.
 */
import { createHmac } from 'node:crypto';
import { kv } from './kv';

const g = globalThis as typeof globalThis & { _limits?: Map<string, { count: number; expiresAt: number }> };
const local = (g._limits ??= new Map());

/** Counts one more use, and says whether that is still within the limit for this period. */
export async function isWithinLimit(name: string, max: number, seconds: number): Promise<boolean> {
  const key = `limit:${name}`;
  if (kv) {
    // The period starts with the first use. In one transaction, so a count can never be left without an end.
    const [, count] = await kv.multi().set(key, 0, { nx: true, ex: seconds }).incr(key).exec<[unknown, number]>();
    return count <= max;
  }
  const now = Date.now();
  const known = local.get(key);
  const entry = known && known.expiresAt > now ? known : { count: 0, expiresAt: now + seconds * 1000 };
  entry.count++;
  local.set(key, entry);
  return entry.count <= max;
}

/** True for the first who asks; everyone else has to wait until the time is over. */
export const claim = (name: string, seconds: number) => isWithinLimit(name, 1, seconds);

/**
 * Stands for the visitor's internet address, without storing the address itself.
 * Vercel sets this header and visitors cannot change it. Another host has to do the same.
 */
export function getVisitorKey(headers: Headers): string {
  const address = headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  // With IPv6 one visitor has a whole network of addresses: the first four groups are theirs
  const network = address.includes(':') && !address.includes('.') ? expandIPv6(address).slice(0, 4).join(':') : address;
  return createHmac('sha256', process.env.DISCOGS_CONSUMER_SECRET ?? '').update(network).digest('base64url').slice(0, 22);
}

function expandIPv6(address: string): string[] {
  const [start, end] = address.toLowerCase().split('::').map(part => part.split(':').filter(Boolean));
  if (!end) return start.map(group => group.replace(/^0+(?=.)/, ''));
  return [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill('0'), ...end].map(group => group.replace(/^0+(?=.)/, ''));
}
