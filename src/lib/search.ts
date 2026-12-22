import { type DiscogsRelease, getDecade } from './discogs';

export interface CollectionFilter {
  query: string;
  genre: string; // '' = all
  decade: string; // '' = all
}

export const NO_FILTER: CollectionFilter = { query: '', genre: '', decade: '' };

/** Lower case and without accents, so "bjork" finds "Björk". */
const simplify = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const words = (query: string) => simplify(query).split(/\s+/).filter(Boolean);

export const isFiltering = ({ query, genre, decade }: CollectionFilter) => !!(genre || decade || words(query).length);

/** Records that match the genre, the decade and every word of the query (in artist, title or label). */
export function filterCollection(releases: DiscogsRelease[], filter: CollectionFilter, masterYears: Record<number, number>): DiscogsRelease[] {
  const wanted = words(filter.query);
  return releases.filter((release) => {
    const { title, artists, labels, genres } = release.basic_information;
    if (filter.genre && !genres?.includes(filter.genre)) return false;
    if (filter.decade && getDecade(release, masterYears) !== filter.decade) return false;
    if (wanted.length === 0) return true;
    const text = simplify([title, ...(artists ?? []).map(a => a.name), ...(labels ?? []).map(l => l.name)].join(' '));
    return wanted.every(word => text.includes(word));
  });
}

/** The genres and decades that occur in the collection, to choose from. */
export function filterOptions(releases: DiscogsRelease[], masterYears: Record<number, number>) {
  const unique = (values: (string | null)[]) => [...new Set(values)].filter((v): v is string => !!v).sort();
  return {
    genres: unique(releases.flatMap(r => r.basic_information.genres ?? [])),
    decades: unique(releases.map(r => getDecade(r, masterYears))),
  };
}
