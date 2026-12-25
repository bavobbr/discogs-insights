import { COLLECTION_PAGE_SIZE } from './cachePolicy';
import { DEFAULT_USERNAME, fetchCollection, type CollectionResponse, type DiscogsAuth, type DiscogsRelease } from './discogs';
import { readCollectionPage } from './discogsCache';
import { RateLimitError } from './rateLimiter';

const LARGEST_PAGE = 100; // that Discogs allows
const MAX_WAIT_MS = 30_000;

/** The newest records of a collection, straight from Discogs. For the demo from the shared cache, when it is there. */
export async function getNewestRecords(auth: DiscogsAuth | undefined, max: number): Promise<DiscogsRelease[]> {
  const deadline = Date.now() + MAX_WAIT_MS;
  const perPage = auth ? LARGEST_PAGE : COLLECTION_PAGE_SIZE; // the cache has pages of this size
  const records = new Map<number, DiscogsRelease>();
  let generation = 0;

  for (let page = 1; records.size < max; page++) {
    const cached = auth ? null : await readCollectionPage(DEFAULT_USERNAME, page, generation);
    const current = cached ?? await fetchInTurn(auth, page, perPage, deadline);
    if (page === 1) generation = current.fetchedAt;
    current.releases.forEach(r => records.set(r.instance_id, r));
    if (current.releases.length === 0 || page >= current.pagination.pages) break;
  }
  return [...records.values()].slice(0, max);
}

/**
 * Elsewhere the browser waits for its turn (see rateLimiter.ts). Here the visitor waits for one answer
 * that takes a few of them, so the server does, up to the deadline.
 */
async function fetchInTurn(auth: DiscogsAuth | undefined, page: number, perPage: number, deadline: number): Promise<CollectionResponse> {
  for (;;) {
    try {
      const response = await fetchCollection(auth, page, perPage);
      if (!response) throw new Error(`Collection page ${page} failed`);
      return response;
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error;
      const wait = error.retryAfterMs + Math.random() * 200; // or everyone comes back at the same moment
      if (Date.now() + wait > deadline) throw error;
      await new Promise(resolve => setTimeout(resolve, wait));
    }
  }
}
