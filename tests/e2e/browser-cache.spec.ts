import type { Page, Route } from '@playwright/test';
import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

// What the browser remembers between visits, and when it asks again.

const HOUR = 60 * 60 * 1000;

const cards = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Album art' });

/** Collects requests. Not those our own server refused for coming too soon after the last one: they are repeated. */
function record(page: Page, part: string) {
  const urls: string[] = [];
  page.on('response', (r) => { if (r.url().includes(part) && r.status() !== 429) urls.push(r.url().split('/api/discogs/')[1]); });
  return urls;
}

/** First visit: ends when the collection and the original years are stored. */
async function visit(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('vinyl_pulse_master_years'))).toContain('501');
}

/** Makes everything in the browser look this much older. */
const age = (page: Page, ms: number) => page.evaluate((ms) => {
  for (const key of Object.keys(localStorage)) {
    const value = localStorage.getItem(key)!;
    localStorage.setItem(key, value.replace(/"fetchedAt":(\d+)/g, (_, t) => `"fetchedAt":${Number(t) - ms}`));
  }
}, ms);

async function edit(route: Route, change: (body: { releases: { id: number; instance_id: number }[]; pagination: { items: number } }) => void) {
  const response = await route.fetch();
  if (response.status() === 429) return route.fulfill({ response }); // too soon after the last one: it is asked again
  const body = await response.json();
  change(body);
  await route.fulfill({ response, json: body });
}

test('a return visit only checks for changes', async ({ page }) => {
  await visit(page);
  const syncs = record(page, '/sync?');
  const masters = record(page, 'master');
  await page.reload();
  await expect(cards(page)).toHaveCount(RECORDS.length);
  await page.waitForTimeout(4000);
  expect(syncs).toHaveLength(1);
  expect(masters).toEqual([]);
});

test('a new record is picked up without downloading everything again', async ({ page }) => {
  await visit(page);
  await page.route('**/api/discogs/sync?page=1&*', (route) => edit(route, (body) => {
    body.releases = [{ ...body.releases[0], id: 900, instance_id: 9000 }, ...body.releases.slice(0, -1)];
    body.pagination.items++;
  }));
  const syncs = record(page, '/sync?');
  await page.reload();
  await expect(cards(page)).toHaveCount(RECORDS.length + 1);
  await page.waitForTimeout(3000);
  expect(syncs).toHaveLength(1);
});

test('swapping one record for another is noticed, although the total stays the same', async ({ page }) => {
  await visit(page);
  await page.route('**/api/discogs/sync?page=1&*', (route) => edit(route, (body) => {
    body.releases[2] = { ...body.releases[2], id: 900, instance_id: 9000 };
  }));
  const syncs = record(page, '/sync?');
  await page.reload();
  await expect.poll(() => syncs.length).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('vinyl_pulse_releases'))).toContain('"instance_id":9000');
  await expect(cards(page)).toHaveCount(RECORDS.length);
});

test('prices and the collection are fetched again after six hours, not before', async ({ page }) => {
  await page.goto('/vault');
  await expect(page.getByText('Archive Integrity')).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });

  await age(page, 5 * HOUR);
  const releases = record(page, '/release/');
  const syncs = record(page, '/sync?');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Midnight Cartography', level: 3 })).toBeVisible();
  await page.waitForTimeout(3000);
  expect(releases).toEqual([]);
  expect(syncs).toHaveLength(1);

  await age(page, 1.1 * HOUR);
  syncs.length = 0;
  await page.reload();
  await expect.poll(() => releases.length, { timeout: 40_000 }).toBe(RECORDS.length);
  expect(syncs.length).toBeGreaterThan(1);
});

test('data stored by the previous version still works', async ({ page }) => {
  await visit(page);
  await page.evaluate(() => {
    const read = (key: string) => JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem('vinyl_pulse_releases', JSON.stringify(read('vinyl_pulse_releases').releases));
    localStorage.setItem('vinyl_pulse_master_years', JSON.stringify({ 501: 1971 }));
    localStorage.setItem('vinyl_pulse_vault_metadata', JSON.stringify({ 101: { id: 101, lowest_price: 1, country: 'UK', community: { have: 1, want: 1, rating: { count: 1, average: 1 } } } }));
  });
  const masters = record(page, 'master');
  await page.goto('/decades');
  await expect(page.getByText('Golden Era').locator('xpath=ancestor::*[contains(@class,"cursor-pointer")]')).toContainText('3 ITEMS');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('vinyl_pulse_releases'))).toContain('"fetchedAt":');
  expect(masters).toEqual([]);
});

test('refresh downloads the collection again without emptying the page', async ({ page }) => {
  await visit(page);
  await page.waitForTimeout(1500);
  const syncs = record(page, '/sync?');
  const masters = record(page, 'master');
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/discogs/sync?page=2&*', async (route) => { await held; await route.continue(); });

  await page.getByRole('button', { name: /Refresh/ }).click();
  await expect(page.getByText(/Loading collection · 6 \/ 13/)).toBeVisible();
  await expect(cards(page)).toHaveCount(RECORDS.length);
  release();
  await expect(page.getByText(/Loading collection/)).toBeHidden();
  await expect(cards(page)).toHaveCount(RECORDS.length);
  expect(syncs).toHaveLength(3);
  expect(syncs[0]).toContain('force=true');
  expect(masters).toEqual([]);
});

test('starts over when the collection changes during the download', async ({ page }) => {
  let changed = false;
  await page.route('**/api/discogs/sync?page=2&*', (route) => edit(route, (body) => {
    if (!changed) body.pagination.items++;
    changed = true;
  }));
  const syncs = record(page, '/sync?');
  await page.goto('/');
  await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
  await expect(cards(page)).toHaveCount(RECORDS.length);
  expect(syncs.filter((url) => url.includes('page=1&'))).toHaveLength(2);
});

test('waits as long as Discogs asks, more than once if needed', async ({ page }) => {
  let refusals = 3;
  await page.route('**/api/discogs/sync?page=1&*', (route) =>
    refusals-- > 0 ? route.fulfill({ status: 429, json: { retryAfterMs: 300 } }) : route.continue());
  await page.goto('/');
  await expect(cards(page)).toHaveCount(RECORDS.length);
});
