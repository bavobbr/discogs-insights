/**
 * Server-side cache for Discogs API responses, shared by all visitors.
 * See cachePolicy.ts for how long things are kept.
 *
 * Only successful answers belong here. A cache problem never breaks a request:
 * reads count as a miss and writes are skipped. Without KV (local dev) nothing is cached.
 */

import type { CollectionResponse, PriceSuggestion, ReleaseDetails } from './discogs';
import { MAX_AGE, isFresh } from './cachePolicy';
import { kv } from './kv';

async function readMany<T>(keys: string[]): Promise<(T | null)[]> {
  if (!kv || keys.length === 0) return keys.map(() => null);
  try {
    return await kv.mget<(T | null)[]>(...keys);
  } catch (error) {
    console.error('[Cache] Read failed:', error);
    return keys.map(() => null);
  }
}

async function read<T>(key: string): Promise<T | null> {
  return (await readMany<T>([key]))[0];
}

async function write(key: string, value: unknown, maxAgeMs: number): Promise<void> {
  const seconds = Math.floor(maxAgeMs / 1000);
  if (!kv || seconds <= 0) return;
  try {
    await kv.set(key, value, { ex: seconds });
  } catch (error) {
    console.error('[Cache] Write failed:', error);
  }
}

// ─── Guest collection ─────────────────────────────────────────────────────────
//
// Page 1 starts a generation, named after the time it was fetched. The other pages are stored
// under that generation and expire with it, so pages of different ages are never combined.

const collectionKey = (username: string, page: number, generation: number) =>
  page === 1 ? `collection:v2:${username}:p1` : `collection:v2:${username}:${generation}:p${page}`;

export async function readCollectionPage(username: string, page: number, generation: number): Promise<CollectionResponse | null> {
  if (page > 1 && !isFresh(generation, MAX_AGE.collection)) return null;
  return read<CollectionResponse>(collectionKey(username, page, generation));
}

export async function writeCollectionPage(username: string, page: number, generation: number, data: CollectionResponse): Promise<void> {
  if (!isFresh(generation, MAX_AGE.collection)) return;
  await write(collectionKey(username, page, generation), data, generation + MAX_AGE.collection - Date.now());
}

export const readAccountCurrency = (username: string) => read<string>(`currency:${username}`);

export const writeAccountCurrency = (username: string, currency: string) =>
  write(`currency:${username}`, currency, MAX_AGE.accountCurrency);

// ─── Release details: community stats and lowest price ────────────────────────
//
// Kept per currency, because Discogs gives the price in the currency of whoever asks.

export async function readReleaseDetails(ids: number[], currency: string | null): Promise<Record<number, ReleaseDetails>> {
  if (!currency) return {};
  const found = await readMany<ReleaseDetails>(ids.map(id => `release:${currency}:${id}`));
  return Object.fromEntries(
    found.flatMap((details, i) => (details && isFresh(details.fetchedAt, MAX_AGE.releaseDetails) ? [[ids[i], details]] : []))
  );
}

export async function writeReleaseDetails(details: ReleaseDetails): Promise<void> {
  if (!details.currency) return;
  await write(`release:${details.currency}:${details.id}`, details, MAX_AGE.releaseDetails);
}

// ─── Prices: what a release is worth ──────────────────────────────────────────

export async function readPriceSuggestions(ids: number[]): Promise<Record<number, PriceSuggestion>> {
  const found = await readMany<PriceSuggestion>(ids.map(id => `price:${id}`));
  return Object.fromEntries(
    found.flatMap((price, i) => (price && isFresh(price.fetchedAt, MAX_AGE.price) ? [[ids[i], price]] : []))
  );
}

export const writePriceSuggestion = (price: PriceSuggestion) => write(`price:${price.id}`, price, MAX_AGE.price);

// ─── Master years: original release year ──────────────────────────────────────

// Discogs confirmed there is no year. Not 0: older versions also stored 0 when a request failed.
const NO_YEAR = -1;

export interface MasterYear {
  id: number;
  year: number | null;
}

export async function readMasterYears(ids: number[]): Promise<Record<number, MasterYear>> {
  const found = await readMany<number>(ids.map(id => `master:${id}`));
  return Object.fromEntries(
    found.flatMap((year, i) => (year ? [[ids[i], { id: ids[i], year: year === NO_YEAR ? null : year }]] : []))
  );
}

export async function writeMasterYear({ id, year }: MasterYear): Promise<void> {
  await write(`master:${id}`, year ?? NO_YEAR, MAX_AGE.masterYear);
}
