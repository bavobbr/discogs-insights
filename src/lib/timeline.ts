/** How a collection moves through time: when records were added, when they were pressed and when the music came out. */

import { type DiscogsRelease, getDecade, getYear } from './discogs';

type MasterYears = Record<number, number>; // master_id -> original release year

export interface DecadeShare {
  decade: string; // "1970s"
  releases: DiscogsRelease[];
  share: number; // 0 to 1, of the records added that year
}

export interface AddedYear {
  year: number;
  total: number;
  decades: DecadeShare[]; // every decade of the collection, oldest first
}

/** Fewer records than this say little about someone's taste in a year. */
const MIN_RECORDS_FOR_TASTE = 5;

/** Per year in which records were added, oldest first: which decades the music is from. Undated records are left out. */
export function analyzeTaste(releases: DiscogsRelease[], masterYears: MasterYears): AddedYear[] {
  const years = new Map<number, Map<string, DiscogsRelease[]>>();
  const starts = new Set<number>();

  for (const release of releases) {
    const decade = getDecade(release, masterYears);
    const added = new Date(release.date_added).getFullYear();
    if (!decade || !added) continue;
    starts.add(parseInt(decade, 10));
    const decades = years.get(added) ?? new Map<string, DiscogsRelease[]>();
    years.set(added, decades.set(decade, [...(decades.get(decade) ?? []), release]));
  }
  if (starts.size === 0) return [];

  // Without gaps, so the columns are a real time scale
  const first = Math.min(...starts);
  const columns = Array.from({ length: (Math.max(...starts) - first) / 10 + 1 }, (_, i) => `${first + i * 10}s`);

  return [...years].sort(([a], [b]) => a - b).map(([year, decades]) => {
    const total = [...decades.values()].reduce((sum, r) => sum + r.length, 0);
    return {
      year,
      total,
      decades: columns.map(decade => {
        const found = decades.get(decade) ?? [];
        return { decade, releases: found, share: found.length / total };
      }),
    };
  });
}

/** The first and the latest year with enough records to compare. Null if there are no two such years. */
export function getThenAndNow(taste: AddedYear[]): { then: AddedYear; now: AddedYear } | null {
  const telling = taste.filter(y => y.total >= MIN_RECORDS_FOR_TASTE);
  return telling.length > 1 ? { then: telling[0], now: telling[telling.length - 1] } : null;
}

/** The decade with the most records. */
export const topDecade = (year: AddedYear): DecadeShare =>
  year.decades.reduce((top, d) => (d.releases.length > top.releases.length ? d : top));

export interface Journey {
  release: DiscogsRelease;
  original: number; // year the music came out
  pressed: number; // year of this pressing
  gap: number;
}

/** Records of which both the original year and the year of the pressing are known, longest journey first. */
export function analyzeJourneys(releases: DiscogsRelease[], masterYears: MasterYears): Journey[] {
  return releases
    .flatMap(release => {
      const { master_id: masterId, year: pressed } = release.basic_information;
      const original = masterYears[masterId];
      if (!original || !pressed) return [];
      // Discogs sometimes has a pressing from before the "original": a mistake in the data
      return [{ release, original, pressed, gap: Math.max(0, pressed - original) }];
    })
    .sort((a, b) => b.gap - a.gap);
}

export interface Anniversary {
  age: number;
  year: number; // when the music came out
  releases: DiscogsRelease[];
}

/** Music that turns a round age in the given year (every ten years, and 25 and 75), oldest first. */
export function getAnniversaries(releases: DiscogsRelease[], masterYears: MasterYears, inYear: number): Anniversary[] {
  const byAge = new Map<number, DiscogsRelease[]>();
  for (const release of releases) {
    const year = getYear(release, masterYears);
    const age = year ? inYear - year : 0;
    if (age <= 0 || (age % 10 !== 0 && age % 25 !== 0)) continue;
    byAge.set(age, [...(byAge.get(age) ?? []), release]);
  }
  return [...byAge]
    .sort(([a], [b]) => b - a)
    .map(([age, found]) => ({ age, year: inYear - age, releases: found }));
}

/** Covers to decorate a card with: one per album, without the empty images Discogs uses when there is none. */
export const getCovers = (releases: DiscogsRelease[], max: number): string[] =>
  [...new Map(releases.map(r => [r.basic_information.master_id || -r.id, r])).values()]
    .map(r => r.basic_information.cover_image)
    .filter(url => url?.startsWith('http') && !url.includes('spacer.gif'))
    .slice(0, max);
