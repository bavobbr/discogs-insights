/**
 * Server-side Discogs rate-limit guard.
 *
 * Discogs allows 60 requests per minute, so every account gets one turn per second. Whoever takes the
 * turn may call Discogs; everyone else is refused with a RateLimitError until the second is over.
 *
 * This is a FAST-FAIL guard, not a queue. It never sleeps. The client owns pacing
 * (see clientRateLimiter.ts): the route returns 429, and the client waits and tries again.
 *
 * In production (Vercel serverless) every function instance has its own memory, so the turns are kept
 * in the KV store (Redis, see kv.ts). In local development, a single process, they are kept in memory.
 */

import { kv } from './kv';

// The client keeps 1200ms between its requests, so with one visitor small delays do not lead to a refusal
const TURN_MS = 1000;

// Use globalThis so the Map survives Next.js hot-module re-initialization in dev.
// Each route compiles separately and would otherwise get a fresh module instance.
const g = globalThis as typeof globalThis & { _discogsTurns?: Map<string, number> };
const localTurns = (g._discogsTurns ??= new Map<string, number>()); // account -> when its last turn began

export class RateLimitError extends Error {
  constructor(public readonly retryAfterMs: number) {
    super(`Rate limited — retry after ${retryAfterMs}ms`);
    this.name = 'RateLimitError';
  }
}

/**
 * Takes the turn, unless somebody else has it. Looking and taking must be a single step:
 * otherwise requests that arrive together all find it free.
 */
async function takeTurn(userKey: string): Promise<boolean> {
  if (kv) {
    // Only written when it is not there yet (nx), and gone by itself after a turn (px)
    return (await kv.set(`discogs:turn:${userKey}`, 1, { nx: true, px: TURN_MS })) !== null;
  }
  const now = Date.now();
  if (now - (localTurns.get(userKey) ?? 0) < TURN_MS) return false;
  localTurns.set(userKey, now);
  return true;
}

/** Runs the task if it is this account's turn. Throws RateLimitError immediately if not — never sleeps. */
export async function enqueueDiscogsRequest<T>(userKey: string, task: () => Promise<T>): Promise<T> {
  if (!(await takeTurn(userKey))) throw new RateLimitError(TURN_MS);
  return task();
}
