/**
 * Client-side Discogs request queue.
 *
 * Runs in the browser where module-level state persists for the lifetime of the
 * tab — so a single queue correctly serialises all Discogs API calls regardless
 * of which component or sync loop triggered them (collection, masters, vault).
 *
 * Answers from the server cache cost no Discogs request, so the next one goes out right after them.
 *
 * All rate-limited fetch calls in DiscogsSyncContext go through `enqueueDiscogsRequest`.
 * Gemini / auth calls bypass this entirely — they are not Discogs rate-limited.
 */

import { CACHE_HEADER } from './cachePolicy';

const MIN_INTERVAL_MS = 1200; // matches server-side guard
// Everyone without a login shares one Discogs limit, so in busy hours this can take many tries
const MAX_ATTEMPTS = 25;

interface QueueEntry {
  task: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
}

const queue: QueueEntry[] = [];
let isProcessing = false;
let lastRequestAt = 0;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** The delay the server asks for when it answers 429, or null if it did not. */
async function getRetryDelay(result: unknown): Promise<number | null> {
  if (!(result instanceof Response) || result.status !== 429) return null;
  const body = await result.clone().json().catch(() => null);
  return body?.retryAfterMs || MIN_INTERVAL_MS;
}

async function run(task: () => Promise<unknown>): Promise<unknown> {
  for (let attempt = 1; ; attempt++) {
    await sleep(Math.max(0, lastRequestAt + MIN_INTERVAL_MS - Date.now()));

    const previousRequestAt = lastRequestAt;
    lastRequestAt = Date.now();
    const result = await task();

    if (result instanceof Response && result.headers.get(CACHE_HEADER) === 'HIT') {
      lastRequestAt = previousRequestAt;
    }

    // Two tabs open, borderline timing, or Discogs itself asking us to slow down
    const retryDelay = await getRetryDelay(result);
    if (retryDelay === null || attempt === MAX_ATTEMPTS) return result;
    // Refused more than once: it is busy. A bit of chance, or everyone refused together comes back together.
    await sleep(retryDelay + (attempt > 1 ? Math.random() * MIN_INTERVAL_MS : 0));
  }
}

async function drain(): Promise<void> {
  if (isProcessing) return;
  isProcessing = true;

  while (queue.length > 0) {
    const entry = queue.shift()!;
    try {
      entry.resolve(await run(entry.task));
    } catch (err) {
      entry.reject(err);
    }
  }

  isProcessing = false;
}

/**
 * Enqueue a rate-limited Discogs API task. Returns a promise that resolves
 * when the task has executed (after waiting its turn in the queue).
 */
export function enqueueDiscogsRequest<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    queue.push({ task, resolve: resolve as (value: unknown) => void, reject });
    drain();
  });
}

/** Current queue depth — useful for debugging. */
export function getClientQueueDepth(): number {
  return queue.length;
}
