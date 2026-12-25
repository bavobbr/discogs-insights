"use client";

import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import type { CollectionResponse, DiscogsRelease, PriceSuggestion, ReleaseDetails } from '@/lib/discogs';
import type { MasterYear } from '@/lib/discogsCache';
import {
  EMPTY_COLLECTION, StoredCollection, StoredYear, clearCollection, clearReleaseDetails, loadCollection, loadMasterYears,
  loadPrices, loadReleaseDetails, loadUser, saveCollection, saveMasterYears, savePrices, saveReleaseDetails, saveUser,
} from '@/lib/browserCache';
import { BULK_LIMIT, COLLECTION_PAGE_SIZE, MAX_AGE, isFresh } from '@/lib/cachePolicy';
import { enqueueDiscogsRequest } from '@/lib/clientRateLimiter';
import { needsPriceCheck } from '@/lib/value';

interface Viewer {
  username: string;
  isLoggedIn: boolean;
}

interface DiscogsSyncContextType {
  releases: DiscogsRelease[];
  isSyncing: boolean;
  progress: number; // 0 to 100
  totalItems: number;
  /** More than totalItems when the collection is too large to show completely. */
  sizeOnDiscogs: number;
  syncedCount: number;
  vaultMetadata: Record<number, ReleaseDetails>;
  /** Only for records that need one, see value.ts. */
  vaultPrices: Record<number, PriceSuggestion>;
  isSyncingVault: boolean;
  vaultScannedCount: number;
  vaultTotalCount: number;
  masterYears: Record<number, number>; // master_id -> original release year
  isSyncingMasters: boolean;
  masterSyncedCount: number;
  masterTotalCount: number;
  /** Whose collection this is. Null for the demo. Not logged in: found by username, because it is public. */
  user: Viewer | null;
  isAuthReady: boolean;
  /** Brings the collection up to date, once per visit. With force: download all of it again now. */
  startSync: (options?: { force?: boolean }) => void;
  syncVaultData: (candidateIds: number[]) => Promise<void>;
  logout: () => void;
}

const DiscogsSyncContext = createContext<DiscogsSyncContextType | undefined>(undefined);

const SAVE_EVERY = 5; // records

/** Calls one of our Discogs routes when its turn comes. */
async function fetchFromDiscogs(url: string): Promise<Response> {
  const res = await enqueueDiscogsRequest(() => fetch(url));
  if (res.status === 401) {
    // The server has ended the login. Load the page again to continue as a guest, with a message.
    window.location.replace('/?auth=expired');
    throw new Error('Discogs login is no longer valid');
  }
  if (res.status === 403) {
    // Shown by username, but the collection was made private since
    window.location.replace('/?auth=private');
    throw new Error('Collection is no longer public');
  }
  return res;
}

/** Whose collection to show. Can need another try: a login from before December 2026 is first checked with Discogs. */
async function fetchViewer(): Promise<{ username?: string; authenticated: boolean }> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('/api/auth/me');
    if (res.ok) return res.json();
    if (res.status === 401) {
      window.location.replace('/?auth=expired');
      throw new Error('Discogs login is no longer valid');
    }
    if (attempt === 5) throw new Error(`Login check failed: ${res.status}`);
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 1000));
  }
}

async function fetchCollectionPage(page: number, { generation = 0, force = false } = {}): Promise<CollectionResponse> {
  const url = `/api/discogs/sync?page=${page}&per_page=${COLLECTION_PAGE_SIZE}&generation=${generation}${force ? '&force=true' : ''}`;
  const res = await fetchFromDiscogs(url);
  if (!res.ok) throw new Error(`Collection page ${page} failed: ${res.status}`);
  return res.json();
}

/**
 * Downloads the rest of the collection, given page 1.
 * isConsistent is false when the collection changed halfway: records may then be missing.
 */
async function downloadCollection(first: CollectionResponse, onProgress: (releases: DiscogsRelease[]) => void) {
  // instance_id identifies a copy; someone can own several copies of the same release (id)
  const releases = new Map(first.releases.map(r => [r.instance_id, r]));
  let isConsistent = true;
  let current = first;
  onProgress([...releases.values()]);

  for (let page = 2; current.pagination.urls.next && page <= current.pagination.pages; page++) {
    current = await fetchCollectionPage(page, { generation: first.fetchedAt });
    if (current.pagination.items !== first.pagination.items) isConsistent = false;
    if (current.releases.length === 0) break;
    current.releases.forEach(r => releases.set(r.instance_id, r));
    onProgress([...releases.values()]);
  }
  return { releases: [...releases.values()], isConsistent };
}

/**
 * Updates a known collection using only page 1 (the newest records) and the total count.
 * Returns null if that cannot explain the difference, for example because records were removed.
 */
function mergeNewest(known: DiscogsRelease[], first: CollectionResponse): DiscogsRelease[] | null {
  const knownIds = new Set(known.map(r => r.instance_id));
  const added = first.releases.filter(r => !knownIds.has(r.instance_id));
  const expected = [...added, ...known];

  const isExplained =
    expected.length === first.pagination.items &&
    added.length < first.releases.length &&
    first.releases.every((r, i) => r.instance_id === expected[i].instance_id);
  return isExplained ? [...first.releases, ...expected.slice(first.releases.length)] : null;
}

type DetailType = 'master' | 'release' | 'price';

/** Everything the server already has, in bulk. Missing or failed lookups are simply not in the result. */
async function fetchCached<T>(type: DetailType, ids: number[]): Promise<Record<number, T>> {
  const chunks = Array.from({ length: Math.ceil(ids.length / BULK_LIMIT) }, (_, i) => ids.slice(i * BULK_LIMIT, (i + 1) * BULK_LIMIT));
  const results = await Promise.all(chunks.map(chunk =>
    fetch(`/api/discogs/cached?type=${type}&ids=${chunk}`).then(res => (res.ok ? res.json() : {})).catch(() => ({}))
  ));
  return Object.assign({}, ...results);
}

/**
 * Gets details for many masters, releases or prices: first from the server cache, then the rest one by one
 * from Discogs. Reports results in batches; ids that failed are counted but not in the results.
 */
async function fetchDetails<T>(type: DetailType, ids: number[], onBatch: (found: Record<number, T>, count: number) => void) {
  const cached = await fetchCached<T>(type, ids);
  onBatch(cached, Object.keys(cached).length);

  let batch: Record<number, T> = {};
  let count = 0;
  const flush = () => {
    if (count > 0) onBatch(batch, count);
    batch = {};
    count = 0;
  };
  try {
    for (const id of ids.filter(id => !(id in cached))) {
      const res = await fetchFromDiscogs(`/api/discogs/${type}/${id}`);
      if (res.ok) batch[id] = await res.json();
      if (++count === SAVE_EVERY) flush();
    }
  } finally {
    flush();
  }
}

export function DiscogsSyncProvider({ children }: { children: React.ReactNode }) {
  const [releases, setReleases] = useState<DiscogsRelease[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [downloadedCount, setDownloadedCount] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [sizeOnDiscogs, setSizeOnDiscogs] = useState(0);
  const [vaultMetadata, setVaultMetadata] = useState<Record<number, ReleaseDetails>>({});
  const [vaultPrices, setVaultPrices] = useState<Record<number, PriceSuggestion>>({});
  const [isSyncingVault, setIsSyncingVault] = useState(false);
  const [vaultScannedCount, setVaultScannedCount] = useState(0);
  const [vaultTotalCount, setVaultTotalCount] = useState(0);
  const [storedYears, setStoredYears] = useState<Record<number, StoredYear>>({});
  const [isSyncingMasters, setIsSyncingMasters] = useState(false);
  const [masterSyncedCount, setMasterSyncedCount] = useState(0);
  const [masterTotalCount, setMasterTotalCount] = useState(0);
  const [user, setUser] = useState<Viewer | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  // Current data for the sync loops, which outlive the render they were started in
  const collectionRef = useRef<StoredCollection>(EMPTY_COLLECTION);
  const vaultMetadataRef = useRef<Record<number, ReleaseDetails>>({});
  const vaultPricesRef = useRef<Record<number, PriceSuggestion>>({});
  const storedYearsRef = useRef<Record<number, StoredYear>>({});

  const isInitialized = useRef(false);
  const hasSynced = useRef(false);
  const latestSync = useRef(0);
  const vaultSyncInProgress = useRef(false);
  const masterSyncInProgress = useRef(false);

  const updateCollection = useCallback((collection: StoredCollection) => {
    collectionRef.current = collection;
    setReleases(collection.releases);
    saveCollection(collection);
  }, []);

  // Restore what we know, then find out whose collection to show
  React.useEffect(() => {
    if (isInitialized.current) return;
    isInitialized.current = true;

    collectionRef.current = loadCollection();
    setReleases(collectionRef.current.releases);
    vaultMetadataRef.current = loadReleaseDetails();
    setVaultMetadata(vaultMetadataRef.current);
    vaultPricesRef.current = loadPrices();
    setVaultPrices(vaultPricesRef.current);
    storedYearsRef.current = loadMasterYears();
    setStoredYears(storedYearsRef.current);

    fetchViewer()
      .then(data => {
        const viewer: Viewer | null = data.username ? { username: data.username, isLoggedIn: data.authenticated } : null;
        // The same person with and without a login gets prices in different currencies
        const owner = viewer && (viewer.isLoggedIn ? viewer.username : `public:${viewer.username}`);

        // Logged in, logged out, or another account: the stored collection is not theirs, nor the currency of the prices
        if (loadUser() !== owner) {
          collectionRef.current = EMPTY_COLLECTION;
          setReleases([]);
          clearCollection();
          vaultMetadataRef.current = {};
          setVaultMetadata({});
          clearReleaseDetails();
          saveUser(owner);
        }

        setUser(viewer);
        setIsAuthReady(true);
      })
      .catch(error => console.error('Login check error:', error));
  }, []);

  // Derived values — no extra setState, no cascading re-renders
  const syncedCount = isSyncing ? downloadedCount : releases.length;
  const progress = isSyncing
    ? totalItems > 0 ? Math.min(100, Math.round((downloadedCount / totalItems) * 100)) : 0
    : releases.length > 0 ? 100 : 0;
  const masterYears = useMemo(
    () => Object.fromEntries(Object.entries(storedYears).map(([id, { year }]) => [id, year])),
    [storedYears]
  );

  const startMasterEnrichment = useCallback(async (releasesToEnrich: DiscogsRelease[]) => {
    if (masterSyncInProgress.current) return;

    const masterIds = new Set(releasesToEnrich.map(r => r.basic_information.master_id).filter(id => id > 0));
    const missing = [...masterIds].filter(id => !(id in storedYearsRef.current));
    if (missing.length === 0) return;

    masterSyncInProgress.current = true;
    setIsSyncingMasters(true);
    setMasterSyncedCount(0);
    setMasterTotalCount(missing.length);
    try {
      await fetchDetails<MasterYear>('master', missing, (found, count) => {
        const fetchedAt = Date.now();
        const years = Object.values(found).map(({ id, year }) => [id, { year: year ?? 0, fetchedAt }]);
        storedYearsRef.current = { ...storedYearsRef.current, ...Object.fromEntries(years) };
        setStoredYears(storedYearsRef.current);
        saveMasterYears(storedYearsRef.current);
        setMasterSyncedCount(prev => prev + count);
      });
    } catch (error) {
      console.error('[Masters] Enrichment error:', error);
    } finally {
      setIsSyncingMasters(false);
      masterSyncInProgress.current = false;
    }
  }, []);

  const startSync = useCallback(async ({ force = false }: { force?: boolean } = {}) => {
    if (hasSynced.current && !force) return;
    hasSynced.current = true;
    const thisSync = ++latestSync.current;
    const isOutdated = () => thisSync !== latestSync.current; // a forced sync took over

    const known = collectionRef.current;
    const isKnown = !force && known.releases.length > 0 && isFresh(known.fetchedAt, MAX_AGE.collection);
    const setSizes = ({ pagination, sizeOnDiscogs }: CollectionResponse) => {
      setTotalItems(pagination.items);
      setSizeOnDiscogs(sizeOnDiscogs ?? pagination.items);
    };
    const beginDownload = () => {
      setDownloadedCount(0);
      setIsSyncing(true);
    };

    try {
      if (!isKnown) beginDownload();

      let first = await fetchCollectionPage(1, { force });
      if (isOutdated()) return;
      setSizes(first);

      const merged = isKnown ? mergeNewest(known.releases, first) : null;
      if (merged) {
        // Keep fetchedAt: only page 1 is new, the rest is as old as it was
        updateCollection({ releases: merged, fetchedAt: known.fetchedAt });
      } else {
        if (isKnown) beginDownload();
        const onProgress = (downloaded: DiscogsRelease[]) => {
          if (isOutdated()) return;
          setDownloadedCount(downloaded.length);
          // With a collection on screen already, wait for the complete new one
          if (known.releases.length === 0) setReleases(downloaded);
        };

        let result = await downloadCollection(first, onProgress);
        if (!result.isConsistent && !isOutdated()) {
          first = await fetchCollectionPage(1, { force: true });
          setSizes(first);
          result = await downloadCollection(first, onProgress);
        }
        if (isOutdated()) return;
        updateCollection({ releases: result.releases, fetchedAt: result.isConsistent ? first.fetchedAt ?? Date.now() : 0 });
      }
      // Only with a complete collection
      startMasterEnrichment(collectionRef.current.releases);
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      if (!isOutdated()) setIsSyncing(false);
    }
  }, [startMasterEnrichment, updateCollection]);

  const syncVaultData = useCallback(async (candidateIds: number[]) => {
    if (vaultSyncInProgress.current) return;

    // A high price is checked as soon as it is found. Until then the record is not done.
    const checkPrices = async (ids: number[]) => {
      const unchecked = ids.filter(id => {
        const details = vaultMetadataRef.current[id];
        return details && needsPriceCheck(details) && !vaultPricesRef.current[id];
      });
      if (unchecked.length === 0) return;
      setVaultScannedCount(prev => prev - unchecked.length);
      try {
        await fetchDetails<PriceSuggestion>('price', unchecked, (found, count) => {
          vaultPricesRef.current = { ...vaultPricesRef.current, ...found };
          setVaultPrices(vaultPricesRef.current);
          savePrices(vaultPricesRef.current);
          setVaultScannedCount(prev => prev + count);
        });
      } catch (error) {
        console.error('Vault price error:', error);
      }
    };

    const known = candidateIds.filter(id => vaultMetadataRef.current[id]);
    const unknown = candidateIds.filter(id => !vaultMetadataRef.current[id]);
    vaultSyncInProgress.current = true;
    setIsSyncingVault(true);
    setVaultScannedCount(known.length);
    setVaultTotalCount(candidateIds.length);
    const checks = [checkPrices(known)];
    try {
      await fetchDetails<ReleaseDetails>('release', unknown, (found, count) => {
        vaultMetadataRef.current = { ...vaultMetadataRef.current, ...found };
        setVaultMetadata(vaultMetadataRef.current);
        saveReleaseDetails(vaultMetadataRef.current);
        setVaultScannedCount(prev => prev + count);
        checks.push(checkPrices(Object.keys(found).map(Number)));
      });
    } catch (error) {
      console.error('Vault sync error:', error);
    }
    await Promise.all(checks);
    setIsSyncingVault(false);
    vaultSyncInProgress.current = false;
  }, []);

  return (
    <DiscogsSyncContext.Provider value={{
      releases,
      isSyncing,
      progress,
      totalItems,
      sizeOnDiscogs,
      syncedCount,
      vaultMetadata,
      vaultPrices,
      isSyncingVault,
      vaultScannedCount,
      vaultTotalCount,
      masterYears,
      isSyncingMasters,
      masterSyncedCount,
      masterTotalCount,
      user,
      isAuthReady,
      startSync,
      syncVaultData,
      logout: () => {
        window.location.href = '/api/auth/logout';
      }
    }}>
      {children}
    </DiscogsSyncContext.Provider>
  );
}

export function useDiscogsSync() {
  const context = useContext(DiscogsSyncContext);
  if (context === undefined) {
    throw new Error('useDiscogsSync must be used within a DiscogsSyncProvider');
  }
  return context;
}
