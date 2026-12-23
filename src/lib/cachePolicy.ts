/**
 * How old each kind of Discogs data may get, in the browser and on the server alike.
 * Everything is stored with the time it was fetched from Discogs, so the two never add up.
 *
 * Discogs' API terms do not allow showing content that is more than six hours out of date.
 * Original release years are the exception we make: they practically never change.
 */
const HOUR = 60 * 60 * 1000;

export const MAX_AGE = {
  collection: 6 * HOUR,
  releaseDetails: 6 * HOUR, // cheapest copy for sale, want/have counts
  price: 6 * HOUR, // Discogs' price suggestions
  accountCurrency: 6 * HOUR,
  masterYear: 30 * 24 * HOUR,
} as const;

export const COLLECTION_PAGE_SIZE = 50;

/** Most ids the bulk cache lookup (/api/discogs/cached) accepts in one request. */
export const BULK_LIMIT = 100;

/** Set on responses that did not cost a Discogs request, so the browser need not pace them. */
export const CACHE_HEADER = 'X-Discogs-Cache';
export const CACHE_HIT = { headers: { [CACHE_HEADER]: 'HIT' } };

export function isFresh(fetchedAt: number | undefined, maxAge: number): boolean {
  return !!fetchedAt && fetchedAt <= Date.now() && Date.now() - fetchedAt < maxAge;
}
