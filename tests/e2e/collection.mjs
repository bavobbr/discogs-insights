/**
 * A small invented collection, served by mock-discogs.mjs in place of the real Discogs API.
 * Every record is here for a reason; see the comments before changing one.
 */

/**
 * @typedef {object} MockRecord
 * @property {number} id
 * @property {string} title
 * @property {string} artist
 * @property {number} artistId
 * @property {number} year        Pressing year (0 = unknown)
 * @property {number} masterId    0 = no master release
 * @property {number} [masterYear] Original release year
 * @property {string[]} genres
 * @property {string[]} styles
 * @property {string} label
 * @property {number} rating
 * @property {number | null} price
 * @property {number} want
 * @property {number} have
 * @property {string} country
 * @property {string} added
 */

/** @type {MockRecord[]} */
export const RECORDS = [
  // The Paper Suns own the most records, so they are the "Collection M.V.P."
  // Reissue: pressed in 2015, originally from 1971. Must land in the 70s.
  { id: 101, title: 'Glass Harbour', artist: 'The Paper Suns', artistId: 1, year: 2015, masterId: 501, masterYear: 1971, genres: ['Rock'], styles: ['Folk Rock'], label: 'Tidewater', rating: 0, price: 20, want: 10, have: 100, country: 'UK', added: '2024-01-01T10:00:00-08:00' },
  { id: 102, title: 'Low Orbit', artist: 'The Paper Suns', artistId: 1, year: 1974, masterId: 0, genres: ['Rock'], styles: ['Prog Rock'], label: 'Tidewater', rating: 0, price: 35, want: 20, have: 100, country: 'UK', added: '2024-01-02T10:00:00-08:00' },
  { id: 103, title: 'Salt & Static', artist: 'The Paper Suns', artistId: 1, year: 1978, masterId: 0, genres: ['Rock', 'Pop'], styles: ['Pop Rock'], label: 'Tidewater', rating: 0, price: 15, want: 5, have: 100, country: 'US', added: '2024-01-03T10:00:00-08:00' },
  // Worth the most: grail number 1. Only 111 asks more, see SUGGESTED.
  { id: 104, title: 'Midnight Cartography', artist: 'Ada Voss', artistId: 2, year: 1983, masterId: 0, genres: ['Electronic'], styles: ['Synth-pop'], label: 'Nocturne', rating: 0, price: 250, want: 90, have: 100, country: 'Germany', added: '2024-01-04T10:00:00-08:00' },
  // Highest want/have ratio: most coveted.
  { id: 105, title: 'Concrete Garden', artist: 'Ada Voss', artistId: 2, year: 1986, masterId: 0, genres: ['Electronic'], styles: ['Ambient'], label: 'Nocturne', rating: 0, price: 80, want: 500, have: 100, country: 'Germany', added: '2024-01-05T10:00:00-08:00' },
  // Rated 5, rare and cheap: hidden gem. The vault leaves its 11 priciest records ("grails") out of the
  // hidden gems, so this must stay outside the top 11 by value.
  { id: 106, title: 'Seven Small Rooms', artist: 'Miro Okafor', artistId: 3, year: 1965, masterId: 0, genres: ['Jazz'], styles: ['Hard Bop'], label: 'Blue Door', rating: 5, price: 5, want: 2, have: 10, country: 'US', added: '2024-01-06T10:00:00-08:00' },
  // Newest addition, deliberately not first in this list: must still come first on the dashboard.
  { id: 107, title: 'Newest Arrival', artist: 'Lantern Club (2)', artistId: 4, year: 2022, masterId: 0, genres: ['Hip Hop'], styles: ['Conscious'], label: 'Corner Shop', rating: 0, price: 25, want: 5, have: 100, country: 'Belgium', added: '2025-06-01T10:00:00-08:00' },
  // No year and no master: must be left out of the decade count.
  { id: 108, title: 'Undated Tape', artist: 'Various', artistId: 5, year: 0, masterId: 0, genres: ['Electronic'], styles: ['Experimental'], label: 'Not On Label', rating: 0, price: null, want: 1, have: 100, country: 'Unknown', added: '2024-01-07T10:00:00-08:00' },
  // Filler: one per artist and genre, enough to push the hidden gem out of the grails.
  { id: 109, title: 'Copper Hymns', artist: 'Ines Halloran', artistId: 6, year: 1994, masterId: 0, genres: ['Classical'], styles: ['Modern'], label: 'Aria', rating: 0, price: 12, want: 5, have: 100, country: 'US', added: '2023-01-01T10:00:00-08:00' },
  { id: 110, title: 'Dub Meridian', artist: 'Kofi Lane', artistId: 7, year: 1996, masterId: 0, genres: ['Reggae'], styles: ['Dub'], label: 'Echo Yard', rating: 0, price: 18, want: 5, have: 100, country: 'US', added: '2023-01-02T10:00:00-08:00' },
  { id: 111, title: 'Slow Freight', artist: 'Otis Marrow', artistId: 8, year: 1958, masterId: 0, genres: ['Blues'], styles: ['Delta Blues'], label: 'Riverbed', rating: 0, price: 900, want: 5, have: 100, country: 'US', added: '2023-01-03T10:00:00-08:00' },
  { id: 112, title: 'Patio Nocturne', artist: 'Lucia Prado', artistId: 9, year: 2004, masterId: 0, genres: ['Latin'], styles: ['Bossa Nova'], label: 'Mirador', rating: 0, price: 22, want: 5, have: 100, country: 'US', added: '2023-01-04T10:00:00-08:00' },
  { id: 113, title: 'Winter Almanac', artist: 'The Hollow Pines', artistId: 10, year: 2009, masterId: 0, genres: ['Folk, World, & Country'], styles: ['Folk'], label: 'Fernway', rating: 0, price: 28, want: 5, have: 100, country: 'US', added: '2023-01-05T10:00:00-08:00' },
];

export const PAGE_SIZE = 6;

/**
 * Discogs' price suggestions, for the only records whose price has to be checked. The mock refuses the others.
 * - 102 has no suggestion, so its price counts as it is;
 * - 111 is offered for far more than it is worth: counts for 60, and is no grail number 1;
 * - 108 has a value although nobody sells it: 40.
 * @type {Record<number, { veryGood: number, veryGoodPlus: number } | null>}
 */
export const SUGGESTED = {
  102: null,
  104: { veryGood: 200, veryGoodPlus: 300 },
  105: { veryGood: 70, veryGoodPlus: 100 },
  108: { veryGood: 40, veryGoodPlus: 58 },
  111: { veryGood: 42, veryGoodPlus: 60 },
};

/** What all records count for together. */
export const TOTAL = '€610';

/** The answer of our own API for the records above. */
export const prices = () => Object.fromEntries(Object.entries(SUGGESTED).map(([id, value]) => [id, {
  id: Number(id), currency: value && 'EUR', fetchedAt: Date.now(),
  veryGood: value && value.veryGood, veryGoodPlus: value && value.veryGoodPlus,
}]));
