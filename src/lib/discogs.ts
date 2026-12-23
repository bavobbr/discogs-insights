import { API_URL, getOAuthHeader } from './oauth';
import { enqueueDiscogsRequest, RateLimitError } from './rateLimiter';

/** oauth: the user's own login. pat: the site's own token, which can only see what is public. */
export interface DiscogsAuth {
  token?: string;
  secret?: string;
  username?: string;
  method: 'pat' | 'oauth';
}

export interface DiscogsRelease {
  id: number;
  instance_id: number;
  date_added: string;
  rating: number;
  basic_information: {
    id: number;
    master_id: number;
    master_url: string;
    resource_url: string;
    thumb: string;
    cover_image: string;
    title: string;
    year: number;
    formats: Array<{
      name: string;
      qty: string;
      text?: string;
      descriptions?: string[];
    }>;
    labels: Array<{
      name: string;
      catno: string;
      entity_type: string;
      entity_type_name: string;
      id: number;
      resource_url: string;
    }>;
    artists: Array<{
      name: string;
      anv: string;
      join: string;
      role: string;
      tracks: string;
      id: number;
      resource_url: string;
    }>;
    genres: string[];
    styles: string[];
  };
}

/** What a release is worth per condition, based on past sales. Null when Discogs has no suggestion. */
export interface PriceSuggestion {
  id: number;
  currency: string | null;
  veryGoodPlus: number | null;
  nearMint: number | null;
  mint: number | null;
  fetchedAt: number; // when this came from Discogs
}

export interface ReleaseDetails {
  id: number;
  community: {
    have: number;
    want: number;
    rating: {
      count: number;
      average: number;
    };
  };
  lowest_price: number | null;
  currency: string | null; // of lowest_price, see accountCurrency.ts
  country: string;
  fetchedAt: number; // when this came from Discogs
}

export interface CollectionResponse {
  pagination: {
    page: number;
    pages: number;
    per_page: number;
    items: number;
    urls: {
      last?: string;
      next?: string;
    };
  };
  releases: DiscogsRelease[];
  fetchedAt: number; // when this came from Discogs; for page 1 also the name of its cache generation
}

export const DEFAULT_USERNAME = process.env.DISCOGS_USERNAME || 'bavobbr';

const DEFAULT_RETRY_MS = 10_000;

/** Discogs no longer accepts the user's login, for example because they revoked it in their settings. */
export class LoginRevokedError extends Error {}

/** The collection of this username cannot be shown without a login: it is private, or there is no such user. */
export class CollectionHiddenError extends Error {
  constructor(public readonly reason: 'private' | 'unknown') {
    super(`Collection not available: ${reason}`);
  }
}

/** Refusals that need more than "it failed": too fast means wait and try again, a revoked login means log out. */
function throwIfRefused(res: Response, auth?: DiscogsAuth) {
  if (res.status === 401 && auth?.method === 'oauth') throw new LoginRevokedError('Discogs login is no longer valid');
  if (res.status !== 429) return;
  const seconds = Number(res.headers.get('Retry-After'));
  throw new RateLimitError(seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_MS);
}

function getAuthHeaders(auth?: DiscogsAuth) {
  const method = auth?.method || 'pat';
  const token = auth?.token || process.env.DISCOGS_PAT;

  if (method === 'pat') {
    return {
      'Authorization': `Discogs token=${token}`,
      'User-Agent': 'VinylPulse/1.0 +github.com/bavobbr',
    };
  }

  // OAuth 1.0a header generation using utility
  return {
     'Authorization': getOAuthHeader(token!, auth!.secret!),
     'User-Agent': 'VinylPulse/1.0 +github.com/bavobbr',
  };
}

function getUsername(auth?: DiscogsAuth) {
  return auth?.username || DEFAULT_USERNAME;
}

/**
 * The account Discogs sees us as: it counts the requests, and its currency is used for prices.
 * Without a login that is the site's own, whoever's collection is shown.
 */
export function getUserKey(auth?: DiscogsAuth): string {
  return (auth?.method === 'oauth' && auth.username) || DEFAULT_USERNAME;
}

export async function fetchCollection(auth?: DiscogsAuth, page: number = 1, perPage: number = 100): Promise<CollectionResponse | null> {
  const username = getUsername(auth);
  const headers = getAuthHeaders(auth);
  const userKey = getUserKey(auth);
  
  if (!headers.Authorization) {
    console.error("Missing authentication credentials.");
    return null;
  }

  return enqueueDiscogsRequest(userKey, async () => {
    const fetchedAt = Date.now();
    // Newest first, so page 1 is enough to see that records were added
    const res = await fetch(`${API_URL}/users/${encodeURIComponent(username)}/collection/folders/0/releases?page=${page}&per_page=${perPage}&sort=added&sort_order=desc`, {
      headers,
      // Next's own cache serves outdated answers while it refreshes. All caching is in discogsCache.ts.
      cache: 'no-store',
    });
    throwIfRefused(res, auth);
    if (auth?.method === 'pat' && res.status === 403) throw new CollectionHiddenError('private');
    if (auth?.method === 'pat' && res.status === 404) throw new CollectionHiddenError('unknown');
    if (!res.ok) {
      console.error(`Failed to fetch collection from Discogs: ${res.statusText}`);
      return null;
    }
    return { ...await res.json(), fetchedAt };
  });
}

/**
 * Fetches extended metadata for a specific release to get community stats and pricing.
 */
export async function fetchReleaseDetails(id: number, currency: string | null, auth?: DiscogsAuth): Promise<ReleaseDetails | null> {
  const headers = getAuthHeaders(auth);
  const userKey = getUserKey(auth);
  if (!headers.Authorization) return null;

  return enqueueDiscogsRequest(userKey, async () => {
    const fetchedAt = Date.now();
    const res = await fetch(`${API_URL}/releases/${id}`, {
      headers,
      cache: 'no-store',
    });
    throwIfRefused(res, auth);

    if (!res.ok) {
      console.warn(`Failed to fetch release ${id}: ${res.statusText}`);
      return null;
    }

    const data = await res.json();
    const scrubbed: ReleaseDetails = {
      id: data.id,
      lowest_price: data.lowest_price,
      currency,
      country: data.country || "Unknown",
      fetchedAt,
      community: {
        have: data.community?.have || 0,
        want: data.community?.want || 0,
        rating: {
          count: data.community?.rating?.count || 0,
          average: data.community?.rating?.average || 0
        }
      }
    };
    return scrubbed;
  });
}

/**
 * Fetches the original release year for a master release.
 * Null means Discogs has no year for it. Throws when the request failed, so that is never cached as "no year".
 */
export async function fetchMasterYear(masterId: number, auth?: DiscogsAuth): Promise<number | null> {
  const headers = getAuthHeaders(auth);
  const userKey = getUserKey(auth);
  if (!headers.Authorization) throw new Error('Missing authentication credentials.');

  return enqueueDiscogsRequest(userKey, async () => {
    const res = await fetch(`${API_URL}/masters/${masterId}`, {
      headers,
      cache: 'no-store',
    });
    throwIfRefused(res, auth);

    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Failed to fetch master ${masterId}: ${res.status} ${res.statusText}`);

    const data = await res.json();
    return data.year || null; // Discogs uses 0 for unknown
  });
}

/**
 * The currency in the account's Discogs settings. Discogs only tells the owner of the account.
 * Not queued: it is one small request per account every few hours, and must not hold up the collection.
 */
export async function fetchAccountCurrency(auth?: DiscogsAuth): Promise<string | null> {
  const headers = getAuthHeaders(auth);
  if (!headers.Authorization) return null;
  try {
    const res = await fetch(`${API_URL}/users/${encodeURIComponent(getUserKey(auth))}`, { headers, cache: 'no-store' });
    return res.ok ? (await res.json()).curr_abbr || null : null;
  } catch (error) {
    console.error('Account currency fetch error:', error);
    return null;
  }
}

/**
 * Fetches what a release is worth per condition. Throws when the request failed, so that is never
 * cached as "no suggestion".
 *
 * Always asks as the site's own account, also for people who are logged in: Discogs only answers
 * accounts that have seller settings, in the currency they sell in.
 */
export async function fetchPriceSuggestion(id: number): Promise<PriceSuggestion> {
  return enqueueDiscogsRequest(getUserKey(), async () => {
    const fetchedAt = Date.now();
    const res = await fetch(`${API_URL}/marketplace/price_suggestions/${id}`, { headers: getAuthHeaders(), cache: 'no-store' });
    throwIfRefused(res);
    if (!res.ok && res.status !== 404) throw new Error(`Failed to fetch price of ${id}: ${res.status} ${res.statusText}`);

    const suggestions: Record<string, { currency: string; value: number } | undefined> = res.ok ? await res.json() : {};
    const nearMint = suggestions['Near Mint (NM or M-)'];
    return {
      id,
      currency: nearMint?.currency ?? null,
      veryGoodPlus: suggestions['Very Good Plus (VG+)']?.value ?? null,
      nearMint: nearMint?.value ?? null,
      mint: suggestions['Mint (M)']?.value ?? null,
      fetchedAt,
    };
  });
}

/**
 * Heuristically identifies potential "Vault" items from a collection
 * based on user ratings and physical format descriptions.
 */
export function identifyVaultCandidates(releases: DiscogsRelease[]): DiscogsRelease[] {
  return [...releases]
    .filter(r => {
      const isFiveStar = r.rating === 5;
      const isSpecialFormat = r.basic_information.formats?.some(f => 
        f.descriptions?.some(d => 
          ["Limited Edition", "Numbered", "Box Set", "Special Edition", "Promo", "White Label"].includes(d)
        )
      );
      return isFiveStar || isSpecialFormat;
    })
    .sort((a, b) => {
      // Prioritize 5-star items, then by year (older might be rarer)
      if (b.rating !== a.rating) return b.rating - a.rating;
      return (a.basic_information.year || 0) - (b.basic_information.year || 0);
    })
    .slice(0, 40); // Rate limit safety buffer
}

export interface CollectionTotal {
  currency: string | null;
  veryGoodPlus: number;
  nearMint: number;
  mint: number;
  pricedCount: number; // copies in the total; Discogs has no suggestion for the others, or they are not looked up yet
}

/** What all copies in the collection are worth together, when all of them are in the same condition. */
export function getCollectionTotal(releases: DiscogsRelease[], prices: Record<number, PriceSuggestion>): CollectionTotal {
  const total: CollectionTotal = { currency: null, veryGoodPlus: 0, nearMint: 0, mint: 0, pricedCount: 0 };
  for (const { id } of releases) {
    const price = prices[id];
    if (!price?.nearMint) continue;
    total.currency ??= price.currency;
    if (price.currency !== total.currency) continue; // the site's account changed currency: never add those up
    total.nearMint += price.nearMint;
    total.veryGoodPlus += price.veryGoodPlus ?? price.nearMint;
    total.mint += price.mint ?? price.nearMint;
    total.pricedCount++;
  }
  return total;
}

/** Original release year if known, otherwise the year of this pressing. Null if Discogs has neither. */
export function getYear(release: DiscogsRelease, masterYears: Record<number, number>): number | null {
  const { master_id: masterId, year } = release.basic_information;
  return (masterId > 0 && masterYears[masterId]) || year || null;
}

export function getDecade(release: DiscogsRelease, masterYears: Record<number, number>): string | null {
  const year = getYear(release, masterYears);
  return year ? `${Math.floor(year / 10) * 10}s` : null;
}

// masterYears: map of master_id -> original release year, fetched via /masters/{id}
export function analyzeDecades(releases: DiscogsRelease[], masterYears: Record<number, number> = {}) {
  const decades: Record<string, { count: number; images: string[]; releases: DiscogsRelease[] }> = {
    '1950s': { count: 0, images: [], releases: [] },
    '1960s': { count: 0, images: [], releases: [] },
    '1970s': { count: 0, images: [], releases: [] },
    '1980s': { count: 0, images: [], releases: [] },
    '1990s': { count: 0, images: [], releases: [] },
    '2000s': { count: 0, images: [], releases: [] },
    '2010s': { count: 0, images: [], releases: [] },
    '2020s': { count: 0, images: [], releases: [] },
  };

  let totalMapped = 0;
  const uniqueYears = new Set<number>();

  for (const r of releases) {
    const year = getYear(r, masterYears);
    if (!year) continue; // Unknown
    
    uniqueYears.add(year);
    const cover = r.basic_information.cover_image;

    let target = '';
    if (year >= 1950 && year < 1960) target = '1950s';
    else if (year >= 1960 && year < 1970) target = '1960s';
    else if (year >= 1970 && year < 1980) target = '1970s';
    else if (year >= 1980 && year < 1990) target = '1980s';
    else if (year >= 1990 && year < 2000) target = '1990s';
    else if (year >= 2000 && year < 2010) target = '2000s';
    else if (year >= 2010 && year < 2020) target = '2010s';
    else if (year >= 2020) target = '2020s';

    if (target) {
      decades[target].count++;
      decades[target].releases.push(r);
      
      // A valid image must exist, start with http, and not contain known Discogs generic placeholder IDs
      const isValidImage = cover && cover.startsWith('http') && !cover.includes('spacer.gif') && !cover.includes('default-') && !cover.includes('/images/default_');
      
      if (isValidImage && decades[target].images.length < 9) {
        decades[target].images.push(cover);
      }
      totalMapped++;
    }
  }

  // Find Peak Decade
  let peakDecade = '1970s';
  let maxCount = 0;
  for (const [decade, data] of Object.entries(decades)) {
    if (data.count > maxCount) {
      maxCount = data.count;
      peakDecade = decade;
    }
  }

  return { decadeData: decades, totalMapped, peakDecade, uniqueYearsCount: uniqueYears.size };
}

export interface GenreStyleData {
  name: string;
  count: number;
  color: string;
  styles: { name: string, count: number, releases: DiscogsRelease[] }[];
}

export function analyzeGenres(releases: DiscogsRelease[]): GenreStyleData[] {
  const genreMeta: Record<string, { count: number, styleCounts: Record<string, { count: number, releases: DiscogsRelease[] }> }> = {};
  
  for (const r of releases) {
    if (r.basic_information.genres && r.basic_information.genres.length > 0) {
      // We consider all genres listed for a release to build a more comprehensive matrix
      for (const genre of r.basic_information.genres) {
        if (!genreMeta[genre]) {
          genreMeta[genre] = { count: 0, styleCounts: {} };
        }
        genreMeta[genre].count++;
        
        if (r.basic_information.styles) {
          for (const style of r.basic_information.styles) {
            if (!genreMeta[genre].styleCounts[style]) {
              genreMeta[genre].styleCounts[style] = { count: 0, releases: [] };
            }
            genreMeta[genre].styleCounts[style].count++;
            
            // Only add valid images to prevent "broken" crate digging records
            if (r.basic_information.cover_image && !r.basic_information.cover_image.includes('spacer.gif')) {
               genreMeta[genre].styleCounts[style].releases.push(r);
            }
          }
        }
      }
    }
  }

  const colors = ['#FF4F00', '#008080', '#FFDB58', '#FFB59E', '#76D6D5', '#353534'];
  
  return Object.entries(genreMeta)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6) // Top 6 genres to keep visualization clean
    .map(([name, data], i) => ({
      name,
      count: data.count,
      color: colors[i % colors.length],
      styles: Object.entries(data.styleCounts)
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 12) // Top 12 styles per genre for the drill-down matrix
        .map(([sName, sData]) => ({ name: sName, count: sData.count, releases: sData.releases }))
    }));
}

export interface VibrationItem {
  name: string;
  count: number;
  releases: DiscogsRelease[];
}

export function getTopVibrations(releases: DiscogsRelease[]) {
  const genreCounts: Record<string, number> = {};
  const genreReleases: Record<string, DiscogsRelease[]> = {};
  const currentYear = new Date().getFullYear();
  const recentCounts: Record<string, number> = {};
  const recentReleases: Record<string, DiscogsRelease[]> = {};
  const styleCounts: Record<string, number> = {};
  const styleReleases: Record<string, DiscogsRelease[]> = {};

  for (const r of releases) {
    if (r.basic_information.genres && r.basic_information.genres.length > 0) {
      const mainGenre = r.basic_information.genres[0];
      genreCounts[mainGenre] = (genreCounts[mainGenre] || 0) + 1;
      if (!genreReleases[mainGenre]) genreReleases[mainGenre] = [];
      genreReleases[mainGenre].push(r);

      const dateAdded = new Date(r.date_added);
      if (dateAdded.getFullYear() >= currentYear - 1) {
        recentCounts[mainGenre] = (recentCounts[mainGenre] || 0) + 1;
        if (!recentReleases[mainGenre]) recentReleases[mainGenre] = [];
        recentReleases[mainGenre].push(r);
      }
    }

    for (const style of r.basic_information.styles ?? []) {
      styleCounts[style] = (styleCounts[style] || 0) + 1;
      if (!styleReleases[style]) styleReleases[style] = [];
      styleReleases[style].push(r);
    }
  }

  const sortedGenres = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]);
  if (sortedGenres.length === 0) return null;

  const topGenres: VibrationItem[] = sortedGenres.slice(0, 8).map(([name, count]) => ({
    name, count, releases: genreReleases[name] || []
  }));

  const sortedRecent = Object.entries(recentCounts).sort((a, b) => b[1] - a[1]);
  const risingRhythms: VibrationItem[] = sortedRecent.slice(0, 8).map(([name, count]) => ({
    name, count, releases: recentReleases[name] || []
  }));

  // Signature styles: top 8 styles across the entire collection
  const signatureStyles: VibrationItem[] = Object.entries(styleCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => ({ name, count, releases: styleReleases[name] || [] }));

  return { topGenres, risingRhythms, signatureStyles };
}

export interface ArtistData {
  id: number;
  name: string;
  count: number;
  releases: DiscogsRelease[];
  image: string;
}

/**
 * Normalizes artist names by removing Discogs-specific suffixes like " (2)".
 */
export function normalizeArtistName(name: string): string {
  return name.replace(/\s\(\d+\)$/, '');
}

/**
 * Aggregates releases by artist and sorts them by frequency.
 */
export function analyzeArtists(releases: DiscogsRelease[]): ArtistData[] {
  const artistMap: Record<number, { name: string; count: number; releases: DiscogsRelease[] }> = {};

  for (const r of releases) {
    if (!r.basic_information.artists) continue;
    
    for (const artist of r.basic_information.artists) {
      if (!artistMap[artist.id]) {
        artistMap[artist.id] = { name: artist.name, count: 0, releases: [] };
      }
      artistMap[artist.id].count++;
      artistMap[artist.id].releases.push(r);
    }
  }

  return Object.entries(artistMap)
    .filter(([id, data]) => {
      const normalized = normalizeArtistName(data.name).toLowerCase();
      // ID 194 is the reserved ID for "Various" in Discogs
      return id !== '194' && normalized !== 'various' && normalized !== 'various artists';
    })
    .map(([id, data]) => {
      // Find a valid cover image from the artist's releases
      const validImage = data.releases.find(r => 
        r.basic_information.cover_image && 
        !r.basic_information.cover_image.includes('spacer.gif')
      )?.basic_information.cover_image || '';

      return {
        id: parseInt(id),
        name: normalizeArtistName(data.name),
        count: data.count,
        releases: data.releases,
        image: validImage
      };
    })
    .sort((a, b) => b.count - a.count);
}
