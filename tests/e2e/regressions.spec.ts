import type { Page } from '@playwright/test';
import type { DiscogsRelease } from '../../src/lib/discogs';
import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

// One test per bug that was fixed. Each failed before its fix.

test('artists page loads the collection when opened directly', async ({ page }) => {
  await page.goto('/artists');
  await expect(page.getByRole('heading', { name: 'The Paper Suns', level: 2 })).toBeVisible();
});

test('persona page loads the collection when opened directly', async ({ page }) => {
  const request = page.waitForRequest('**/api/persona');
  await page.route('**/api/persona', (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto('/persona');
  expect((await request).postDataJSON().releases).toHaveLength(RECORDS.length);
});

test('genre wheel counts a record once, however many genres it has', async ({ page }) => {
  await page.goto('/genre');
  // "Salt & Static" is both Rock and Pop
  await expect(page.getByText(new RegExp(`^${RECORDS.length}\\s*RECORDS$`))).toBeVisible();
});

test('a record removed on Discogs disappears on the next visit', async ({ page }) => {
  const cards = page.getByRole('main').getByRole('button', { name: 'Album art' });
  await page.goto('/');
  await expect(cards).toHaveCount(RECORDS.length);
  await editFirstPage(page, (releases) => releases.slice(1));
  await page.reload();
  await expect(cards).toHaveCount(RECORDS.length - 1);
});

test('vault scan ends when a record cannot be fetched', async ({ page }) => {
  let attempts = 0;
  await page.route('**/api/discogs/release/*', (route) => {
    const id = Number(route.request().url().split('/').pop());
    if (id === 105) {
      attempts++;
      return route.fulfill({ status: 500, json: {} });
    }
    return route.fulfill({ json: { id, lowest_price: 10, country: 'UK', community: { have: 1, want: 1, rating: { count: 1, average: 4 } } } });
  });
  await page.goto('/vault');
  await expect(page.getByText('Archive Integrity')).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });
  await page.waitForTimeout(4000);
  expect(attempts).toBe(1);
});

test('import ratio only counts records with a known country', async ({ page }) => {
  await page.goto('/vault');
  const known = RECORDS.filter((r) => r.country !== 'Unknown');
  const ratio = Math.round((known.filter((r) => r.country !== 'US').length / known.length) * 100);
  await expect(page.getByText('IMPORT RATIO').locator('xpath=..')).toContainText(`${ratio}%`, { timeout: 40_000 });
});

test('opening the guest menu does not start a Discogs login', async ({ page, context }) => {
  await context.clearCookies();
  // Answer the API here, so this does not share the guest rate limit with the guest mode test
  await page.route('**/api/discogs/**', (route) => route.fulfill({ status: 500, json: {} }));
  const logins: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/auth/login')) logins.push(r.url()); });
  await page.goto('/');
  await page.getByRole('button', { name: 'person', exact: true }).click();
  await page.getByRole('link', { name: 'Connect Discogs' }).hover();
  await page.waitForTimeout(1000);
  expect(logins).toEqual([]);
});

test('share images render', async ({ request }) => {
  for (const type of ['collection', 'persona', 'default']) {
    const res = await request.get(`/api/og?type=${type}&title=Test`);
    const body = await res.body();
    expect(body.subarray(1, 4).toString()).toBe('PNG');
    expect(body.length).toBeGreaterThan(5_000);
  }
});

test('local visits are not sent to Google Analytics', async ({ page }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => (window as unknown as Record<string, unknown>)['ga-disable-G-1SS4X620KZ'])).toBe(true);
});

/** Lets a test change the records on the first page of the collection. */
async function editFirstPage(page: Page, edit: (releases: DiscogsRelease[]) => DiscogsRelease[]) {
  await page.route('**/api/discogs/sync?page=1&*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({ response, json: { ...body, releases: edit(body.releases) } });
  });
}

test('two copies of a release both count, but rank once in the vault', async ({ page }) => {
  await editFirstPage(page, (releases) => {
    const original = releases.find((r) => r.id === 104)!;
    return [...releases, { ...original, instance_id: 999_999 }];
  });
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByRole('button', { name: 'Album art' })).toHaveCount(RECORDS.length + 1);
  await expect(main.getByRole('button', { name: /Midnight Cartography/ })).toHaveCount(2);

  await page.getByRole('link', { name: 'The Vault' }).click();
  await expect(page.getByText(`/ ${RECORDS.length} Records`)).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });
  await expect(page.getByRole('heading', { name: 'Midnight Cartography', level: 3 })).toHaveCount(1);
});

test('scrolling keeps loading records until the end', async ({ page }) => {
  const total = 75;
  await page.route('**/api/discogs/sync?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const releases = Array.from({ length: total }, (_, i) => ({
      ...body.releases[0], id: 5000 + i, instance_id: 5000 + i,
      basic_information: { ...body.releases[0].basic_information, id: 5000 + i, master_id: 0 },
    }));
    await route.fulfill({ response, json: { pagination: { ...body.pagination, items: total, pages: 1, urls: {} }, releases } });
  });
  await page.goto('/');
  const cards = page.getByRole('main').getByRole('button', { name: 'Album art' });
  await expect(cards.first()).toBeVisible();
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    expect(await cards.count()).toBe(total);
  }).toPass({ timeout: 10_000 });
});

test('persona page says so when the analysis fails', async ({ page }) => {
  await page.route('**/api/persona', (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto('/persona');
  await expect(page.getByRole('heading', { name: 'No signal' })).toBeVisible();
  await expect(page.getByText('Capturing the Pulse...')).toBeHidden();
});
