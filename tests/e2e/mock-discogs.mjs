/** Stand-in for api.discogs.com. Started by playwright.config.ts. */
import { createServer } from 'node:http';
import { COLLECTION_VALUE, PAGE_SIZE, PRICE_SUGGESTIONS, RECORDS } from './collection.mjs';

const PORT = Number(process.env.MOCK_DISCOGS_PORT);

/** @param {import('./collection.mjs').MockRecord} r */
const toRelease = (r) => ({
  id: r.id,
  instance_id: r.id * 10,
  date_added: r.added,
  rating: r.rating,
  basic_information: {
    id: r.id,
    master_id: r.masterId,
    master_url: '',
    resource_url: '',
    thumb: '',
    cover_image: `https://i.discogs.com/mock/${r.id}.jpeg`,
    title: r.title,
    year: r.year,
    formats: [{ name: 'Vinyl', qty: '1', descriptions: ['LP', 'Album'] }],
    labels: [{ name: r.label, catno: `MOCK-${r.id}`, entity_type: '1', entity_type_name: 'Label', id: 1, resource_url: '' }],
    artists: [{ name: r.artist, anv: '', join: '', role: '', tracks: '', id: r.artistId, resource_url: '' }],
    genres: r.genres,
    styles: r.styles,
  },
});

/** @param {URL} url */
function respond(url) {
  // Each run uses its own /run-<timestamp> prefix so Next's on-disk fetch cache never serves an older run.
  const path = url.pathname.replace(/^\/run-\d+/, '');
  let m;

  if (/^\/users\/[^/]+\/collection\/folders\/0\/releases$/.test(path)) {
    const page = Number(url.searchParams.get('page') ?? 1);
    const pages = Math.ceil(RECORDS.length / PAGE_SIZE);
    return {
      pagination: { page, pages, per_page: PAGE_SIZE, items: RECORDS.length, urls: page < pages ? { next: 'next' } : {} },
      releases: RECORDS.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toRelease),
    };
  }
  if (/^\/users\/[^/]+\/collection\/value$/.test(path)) return COLLECTION_VALUE;
  if ((m = path.match(/^\/masters\/(\d+)$/))) {
    const record = RECORDS.find((r) => r.masterId === Number(m[1]));
    return record && { id: record.masterId, year: record.masterYear };
  }
  if ((m = path.match(/^\/releases\/(\d+)$/))) {
    const r = RECORDS.find((x) => x.id === Number(m[1]));
    return r && {
      id: r.id, lowest_price: r.price, country: r.country,
      community: { have: r.have, want: r.want, rating: { count: 10, average: 4.5 } },
    };
  }
  if (/^\/marketplace\/price_suggestions\/\d+$/.test(path)) return PRICE_SUGGESTIONS;
  return undefined;
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname.endsWith('/oauth/request_token')) {
    res.end('oauth_token=mock-request-token&oauth_token_secret=mock-request-secret');
    return;
  }
  const body = respond(url);
  res.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body ?? { message: 'Not mocked' }));
}).listen(PORT, '127.0.0.1', () => console.log('mock discogs ready'));
