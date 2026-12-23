import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { RECORDS, TOTAL } from './collection.mjs';

// A public Discogs collection is shown for just a username. Nobody has to trust us with access to their account.
// The fake Discogs refuses "private-…" (403), does not know "nobody-…" (404), and "empty-…" has no records.

const discogsCalls = async (): Promise<string[]> => (await fetch('http://127.0.0.1:4010/plain/calls')).json();
const cookie = async (page: Page, name: string) => (await page.context().cookies()).find((c) => c.name === name);
const usernameField = (page: Page) => page.getByRole('textbox', { name: 'Your Discogs username' });

/** For tests that are not about the records: guests share one rate limit, so stay off it. */
const skipCollection = (page: Page) => page.route('**/api/discogs/**', (route) => route.fulfill({ status: 500, json: {} }));

async function show(page: Page, username: string) {
  await usernameField(page).fill(username);
  await page.getByRole('button', { name: 'Show my crates' }).click();
}

const visitAs = (page: Page, username: string, baseURL: string) =>
  page.context().addCookies([{ name: 'discogs_public_username', value: username, url: baseURL, httpOnly: true }]);

test.use({ username: null });

test('a username is enough to see a public collection', async ({ page }) => {
  await page.goto('/');
  await show(page, '  open-crates ');

  await page.getByRole('button', { name: 'Account' }).click({ timeout: 30_000 });
  await expect(page.getByText('open-crates')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Demo collection' })).toBeHidden();
  await expect(page.getByRole('main').getByRole('button', { name: 'Album art' })).toHaveCount(RECORDS.length, { timeout: 40_000 });
  expect(await discogsCalls()).toContain('/users/open-crates/collection/folders/0/releases');

  // No access to the account, so there is nothing to keep but the name
  expect(await cookie(page, 'discogs_session')).toBeUndefined();
  expect((await cookie(page, 'discogs_public_username'))!.httpOnly).toBe(true);

  // Prices belong to the records, so the total needs no login either
  await page.route('**/api/discogs/cached?type=release*', (route) => route.fulfill({
    json: Object.fromEntries(RECORDS.map((r) => [r.id, {
      id: r.id, lowest_price: r.price, currency: 'EUR', country: r.country, fetchedAt: Date.now(),
      community: { have: r.have, want: r.want, rating: { count: 1, average: 4 } },
    }])),
  }));
  await page.getByRole('banner').getByRole('link', { name: 'The Vault' }).click();
  await expect(page.getByRole('region', { name: 'Collection total' })).toContainText(TOTAL.nearMint);
});

for (const [username, text] of [['private-crates', 'private'], ['nobody-here', 'no Discogs user'], ['empty-crates', 'no records'], ['..', 'no Discogs user']]) {
  test(`"${username}" is explained, and nothing is remembered`, async ({ page }) => {
    await skipCollection(page);
    await page.goto('/');
    await show(page, username);
    await expect(page.getByRole('main').getByRole('alert')).toContainText(text, { timeout: 30_000 });
    expect(await cookie(page, 'discogs_public_username')).toBeUndefined();
  });
}

test('a private collection comes with both ways out', async ({ page }) => {
  await skipCollection(page);
  await page.goto('/');
  await show(page, 'private-crates');
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert.getByRole('link', { name: 'Discogs privacy settings' })).toHaveAttribute('href', 'https://www.discogs.com/settings/privacy', { timeout: 30_000 });
  await expect(alert).toContainText('log in');
});

test('the login says honestly what it gives access to', async ({ page }) => {
  await skipCollection(page);
  await page.goto('/');
  const intro = page.getByRole('region', { name: 'Demo collection' });
  await expect(intro).toContainText('no read-only login');
  await expect(intro).toContainText('full access');
  await expect(intro.getByRole('link', { name: 'Log in with Discogs' })).toHaveAttribute('href', '/api/auth/login');
});

test('other pages ask for the username in a window, and stay on that page', async ({ page }) => {
  await skipCollection(page);
  await page.goto('/then-and-now');
  await page.getByRole('banner').getByRole('button', { name: 'My records' }).click();
  const dialog = page.getByRole('dialog', { name: 'See your own records' });
  await expect(usernameField(page)).toBeFocused();
  await expect(dialog.getByRole('link', { name: 'Log in with Discogs' })).toHaveAttribute('href', '/api/auth/login?from=%2Fthen-and-now');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('banner').getByRole('button', { name: 'My records' }).click();
  await show(page, 'open-crates');
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/then-and-now$/);
});

test('a collection that is no longer public ends with a message', async ({ page, baseURL }) => {
  await visitAs(page, 'private-crates', baseURL!);
  await page.goto('/genre');
  await expect(page.getByRole('main').getByRole('status')).toContainText('no longer public', { timeout: 40_000 });
  expect(await cookie(page, 'discogs_public_username')).toBeUndefined();
});

test('leaving a public collection leads back to the demo', async ({ page, baseURL }) => {
  await skipCollection(page);
  await visitAs(page, 'open-crates', baseURL!);
  await page.goto('/');
  await page.getByRole('button', { name: 'Account' }).click();
  await expect(page.getByRole('link', { name: 'Log in with Discogs' })).toBeVisible();
  await page.getByRole('button', { name: 'Show another collection' }).click();
  await expect(page.getByRole('region', { name: 'Demo collection' })).toBeVisible();
  expect(await cookie(page, 'discogs_public_username')).toBeUndefined();
});

test('logging in replaces the username', async ({ page, baseURL }) => {
  await visitAs(page, 'open-crates', baseURL!);
  const login = await page.request.get('/api/auth/login', { maxRedirects: 0 });
  const token = new URL(login.headers().location).searchParams.get('oauth_token');
  await page.request.get(`/api/auth/callback?oauth_token=${token}&oauth_verifier=ok`, { maxRedirects: 0 });
  expect(await (await page.request.get('/api/auth/me')).json()).toEqual({ authenticated: true, username: 'mock-user' });
  expect(await cookie(page, 'discogs_public_username')).toBeUndefined();
});

test('many visitors at once wait for their turn instead of failing', async ({ page }) => {
  await page.route('**/api/auth/username', async (route) => {
    // The first ten times somebody else was just before us
    if (++busy <= 10) return route.fulfill({ status: 429, json: { error: 'Rate limited', retryAfterMs: 20 } });
    return route.fulfill({ status: 404, json: { error: 'unknown' } });
  });
  let busy = 0;
  await skipCollection(page);
  await page.goto('/');
  await show(page, 'someone');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('no Discogs user', { timeout: 40_000 });
});
