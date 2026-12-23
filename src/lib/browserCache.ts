/**
 * What the browser remembers between visits (localStorage). See cachePolicy.ts for how long.
 *
 * The collection belongs to one user, and the release details are in that user's currency. What
 * releases are worth and master years are the same for everyone, so they survive switching between accounts.
 */

import type { DiscogsRelease, PriceSuggestion, ReleaseDetails } from './discogs';
import { MAX_AGE, isFresh } from './cachePolicy';

const KEYS = {
  collection: 'vinyl_pulse_releases',
  releaseDetails: 'vinyl_pulse_vault_metadata',
  prices: 'vinyl_pulse_prices',
  masterYears: 'vinyl_pulse_master_years',
  user: 'vinyl_pulse_user',
};

export interface StoredCollection {
  releases: DiscogsRelease[];
  fetchedAt: number; // when all of it was last downloaded; 0 = download again
}

/** The original release year, or 0 when Discogs has none. */
export interface StoredYear {
  year: number;
  fetchedAt: number;
}

export const EMPTY_COLLECTION: StoredCollection = { releases: [], fetchedAt: 0 };

function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch (error) {
    console.error(`[Storage] Could not read ${key}:`, error);
    return null;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // Usually a full localStorage. The app keeps working, but has to fetch this again next time.
    console.error(`[Storage] Could not save ${key}:`, error);
  }
}

/** Also returns an outdated collection: it is shown for the few seconds a new download takes. */
export function loadCollection(): StoredCollection {
  const stored = load(KEYS.collection) as StoredCollection | DiscogsRelease[] | null;
  if (Array.isArray(stored)) return { releases: stored, fetchedAt: 0 }; // format before expiry dates
  return stored?.releases ? stored : EMPTY_COLLECTION;
}

export const saveCollection = (collection: StoredCollection) => save(KEYS.collection, collection);

export const clearCollection = () => localStorage.removeItem(KEYS.collection);

export function loadReleaseDetails(): Record<number, ReleaseDetails> {
  const stored = (load(KEYS.releaseDetails) ?? {}) as Record<number, ReleaseDetails>;
  return Object.fromEntries(Object.entries(stored).filter(([, d]) => d?.currency !== undefined && isFresh(d.fetchedAt, MAX_AGE.releaseDetails)));
}

export const clearReleaseDetails = () => localStorage.removeItem(KEYS.releaseDetails);

export const saveReleaseDetails = (details: Record<number, ReleaseDetails>) => save(KEYS.releaseDetails, details);

export function loadPrices(): Record<number, PriceSuggestion> {
  const stored = (load(KEYS.prices) ?? {}) as Record<number, PriceSuggestion>;
  return Object.fromEntries(Object.entries(stored).filter(([, price]) => isFresh(price?.fetchedAt, MAX_AGE.price)));
}

export const savePrices = (prices: Record<number, PriceSuggestion>) => save(KEYS.prices, prices);

export function loadMasterYears(): Record<number, StoredYear> {
  const stored = (load(KEYS.masterYears) ?? {}) as Record<number, StoredYear | number>;
  return Object.fromEntries(
    Object.entries(stored)
      // A plain number is the format before expiry dates. Those years are still right.
      .map(([id, y]): [string, StoredYear] => [id, typeof y === 'number' ? { year: y, fetchedAt: Date.now() } : y])
      .filter(([, y]) => isFresh(y?.fetchedAt, MAX_AGE.masterYear))
  );
}

export const saveMasterYears = (years: Record<number, StoredYear>) => save(KEYS.masterYears, years);

export const loadUser = () => localStorage.getItem(KEYS.user);

export function saveUser(username: string | null) {
  if (username) localStorage.setItem(KEYS.user, username);
  else localStorage.removeItem(KEYS.user);
}
