import { test, expect } from './fixtures';
import { RECORDS, SUGGESTED, TOTAL } from './collection.mjs';

// The cache all visitors share. Runs on a second app server that has the key-value store switched on.

const discogsCalls = async (): Promise<string[]> => (await fetch('http://127.0.0.1:4010/cached/calls')).json();

test.describe.configure({ mode: 'serial' });
test.use({ baseURL: 'http://127.0.0.1:3101', scanPrices: true });

test('the first visitor fills the cache', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/vault');
  await expect(page.getByText('Archive Integrity')).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 70_000 });
  await expect(page.getByRole('region', { name: 'Collection total' })).toContainText(TOTAL);
  const calls = await discogsCalls();
  expect(calls.filter((path) => path.startsWith('/releases/'))).toHaveLength(RECORDS.length);
  // Only for prices that need a check
  expect(calls.filter((path) => path.startsWith('/marketplace/')).map((path) => path.split('/').pop()).sort()).toEqual(Object.keys(SUGGESTED));
  expect(calls).toContain('/masters/501');
});

test('the next visitor gets details and years at once, without asking Discogs', async ({ page }) => {
  const before = await discogsCalls();
  await page.goto('/vault');
  await expect(page.getByRole('heading', { name: 'Midnight Cartography', level: 3 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Collection total' })).toContainText(TOTAL);
  await page.getByRole('link', { name: 'Decade Heatmap' }).click();
  await expect(page.getByText('Golden Era').locator('xpath=ancestor::*[contains(@class,"cursor-pointer")]')).toContainText('3 ITEMS');
  const calls = (await discogsCalls()).slice(before.length);
  expect(calls.filter((path) => /^\/(releases|masters|marketplace)\//.test(path))).toEqual([]);
  // Their own collection is never taken from the shared cache
  expect(calls.filter((path) => path.endsWith('/releases'))).toHaveLength(3);
});

test.describe('guests', () => {
  test.use({ username: null });

  test('share one copy of the collection', async ({ page, browser, baseURL }) => {
    await page.goto('/');
    await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
    const before = await discogsCalls();

    const context = await browser.newContext({ baseURL });
    const second = await context.newPage();
    await second.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
    const start = Date.now();
    await second.goto('/');
    await expect(second.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
    await expect(second.getByRole('main').getByRole('button', { name: 'Album art' })).toHaveCount(RECORDS.length);
    expect(Date.now() - start).toBeLessThan(3000); // no pacing between cached pages
    await context.close();
    expect((await discogsCalls()).slice(before.length)).toEqual([]);
  });
});

test('a failed year lookup is not remembered as "no year"', async ({ request }) => {
  const lookUp = async (id: number) => {
    await new Promise((resolve) => setTimeout(resolve, 1300));
    const response = await request.get(`/api/discogs/master/${id}`);
    return { status: response.status(), body: await response.json() };
  };
  expect((await lookUp(9001)).status).toBe(500);
  expect(await lookUp(9001)).toEqual({ status: 200, body: { id: 9001, year: 1980 } });

  // Discogs says we are too fast: passed on, so the browser waits and tries again
  expect(await lookUp(9002)).toMatchObject({ status: 429, body: { retryAfterMs: 1000 } });
  expect((await lookUp(9002)).body.year).toBe(1980);

  // Discogs really has no year: remembered
  expect((await lookUp(9003)).body.year).toBeNull();
  const cached = await request.get('/api/discogs/cached?type=master&ids=9001,9002,9003,9009');
  expect(await cached.json()).toEqual({
    9001: { id: 9001, year: 1980 }, 9002: { id: 9002, year: 1980 }, 9003: { id: 9003, year: null },
  });
});

test('prices in different currencies are kept apart', async ({ playwright, baseURL }) => {
  const cachedFor = async (username: string) => {
    const session = JSON.stringify({ token: 't', secret: 's', username });
    const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: `discogs_session=${encodeURIComponent(session)}` } });
    const me = await context.get('/api/auth/me'); // looks up the currency of the account
    const cookie = me.headers()['set-cookie'].split(';')[0];
    const details = await (await context.get('/api/discogs/cached?type=release&ids=104', { headers: { Cookie: cookie } })).json();
    await context.dispose();
    return details;
  };
  expect((await cachedFor('euro-user'))[104]).toMatchObject({ lowest_price: 250, currency: 'EUR' });
  expect(await cachedFor('pound-user')).toEqual({});
});

test('bulk lookup rejects bad input', async ({ request }) => {
  const tooMany = Array.from({ length: 101 }, (_, i) => i + 1).join();
  for (const query of ['type=user&ids=1', 'type=master&ids=', 'type=master&ids=1,x', 'type=price&ids=x', `type=release&ids=${tooMany}`]) {
    expect((await request.get(`/api/discogs/cached?${query}`)).status(), query.slice(0, 40)).toBe(400);
  }
});
