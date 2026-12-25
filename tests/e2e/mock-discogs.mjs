/** Stand-in for api.discogs.com. Started by playwright.config.ts. */
import { createServer } from 'node:http';
import { PAGE_SIZE, RECORDS, SUGGESTED } from './collection.mjs';
import { handleGemini, prompts } from './mock-gemini.mjs';
import { handleKv } from './mock-kv.mjs';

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

/** Calls that reached "Discogs", per app server: each uses its own prefix. @type {Record<string, string[]>} */
const calls = { plain: [], cached: [], persona: [] };

/** Masters whose first request fails, with that status. @type {Map<string, number>} */
const failOnce = new Map([['/masters/9001', 500], ['/masters/9002', 429]]);

/** @param {string} path @param {URL} url */
function respond(path, url) {
  let m;

  if (/^\/users\/[^/]+\/collection\/folders\/0\/releases$/.test(path)) {
    const page = Number(url.searchParams.get('page') ?? 1);
    const pages = Math.ceil(RECORDS.length / PAGE_SIZE);
    const records = url.searchParams.get('sort') === 'added'
      ? [...RECORDS].sort((a, b) => Date.parse(b.added) - Date.parse(a.added))
      : RECORDS;
    return {
      pagination: { page, pages, per_page: PAGE_SIZE, items: RECORDS.length, urls: page < pages ? { next: 'next' } : {} },
      releases: records.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(toRelease),
    };
  }
  if (/^\/masters\/900\d$/.test(path)) return { id: Number(path.slice(9)), year: path.endsWith('3') ? 0 : 1980 };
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
  if ((m = path.match(/^\/users\/([^/]+)$/))) return { username: m[1], curr_abbr: m[1].startsWith('pound') ? 'GBP' : 'EUR' };
  if ((m = path.match(/^\/marketplace\/price_suggestions\/(\d+)$/))) {
    const value = SUGGESTED[Number(m[1])];
    if (value === undefined) return undefined;
    return value ? {
      'Very Good Plus (VG+)': { currency: 'EUR', value: value.veryGoodPlus },
      'Very Good (VG)': { currency: 'EUR', value: value.veryGood },
      'Poor (P)': { currency: 'EUR', value: 1 },
    } : {};
  }
  return undefined;
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname.endsWith('/oauth/request_token')) {
    res.end('oauth_token=mock-request-token&oauth_token_secret=mock-request-secret');
    return;
  }
  if (url.pathname.endsWith('/oauth/access_token')) {
    res.end('oauth_token=mock-access-token&oauth_token_secret=mock-access-secret');
    return;
  }
  const json = (/** @type {number} */ status, /** @type {unknown} */ body, headers = {}) =>
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers }).end(JSON.stringify(body));

  if (url.pathname.startsWith('/kv')) {
    let body = '';
    for await (const chunk of req) body += chunk;
    return json(200, handleKv(JSON.parse(body), req.headers['upstash-encoding'] === 'base64'));
  }
  if (url.pathname === '/gemini/prompts') return json(200, prompts);
  if (url.pathname.startsWith('/gemini/')) {
    let body = '';
    for await (const chunk of req) body += chunk;
    return json(200, handleGemini(url.pathname, JSON.parse(body)));
  }
  const [, server, path] = url.pathname.match(/^\/(plain|cached|persona)(\/.*)$/) ?? [];
  if (!server) return json(404, { message: 'Not mocked' });
  if (path === '/calls') return json(200, calls[server]);
  if (req.headers.authorization?.includes('oauth_token="revoked"')) return json(401, { message: 'Invalid token.' });
  if (req.headers.authorization?.includes('oauth_token="unlucky"')) return json(503, { message: 'Mocked failure' });
  if (path === '/oauth/identity') return json(200, { username: 'mock-user' });

  calls[server].push(path);
  // Only accounts with seller settings get price suggestions, and most users are no sellers
  if (path.startsWith('/marketplace/') && req.headers.authorization?.startsWith('OAuth')) return json(200, {});
  const failure = failOnce.get(path);
  if (failure) {
    failOnce.delete(path);
    return json(failure, { message: 'Mocked failure' }, { 'Retry-After': '1' });
  }
  // Without the owner's login, a private collection is refused
  const [, owner] = path.match(/^\/users\/([^/]+)\/collection\/.+$/) ?? [];
  const isOwner = req.headers.authorization?.startsWith('OAuth') || owner === 'mock-guest';
  if (owner && !isOwner) {
    if (owner.startsWith('nobody-')) return json(404, { message: 'User does not exist or may have been deleted.' });
    if (owner.startsWith('private-')) return json(403, { message: 'You are not allowed to view this resource.' });
    if (owner.startsWith('empty-')) return json(200, { pagination: { page: 1, pages: 1, per_page: 1, items: 0, urls: {} }, releases: [] });
  }
  const body = respond(path, url);
  return json(body ? 200 : 404, body ?? { message: 'Not mocked' });
}).listen(PORT, '127.0.0.1', () => console.log('mock discogs ready'));
