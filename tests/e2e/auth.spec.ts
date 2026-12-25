import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, loginValue, oldLoginValue } from './fixtures';

const DAY = 24 * 60 * 60;

const session = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'discogs_session');
const daysLeft = async (page: Page) => ((await session(page))!.expires - Date.now() / 1000) / DAY;
const message = (page: Page) => page.getByRole('main').getByRole('status');

/** Guests share one rate limit. These tests are not about the collection, so keep them off it. */
const skipCollection = (page: Page) => page.route('**/api/discogs/**', (route) => route.fulfill({ status: 500, json: {} }));

test.describe('signed out', () => {
  test.use({ username: null });

  test('connecting Discogs signs in and is remembered', async ({ page, baseURL }) => {
    // Stands in for the Discogs page where the user clicks "Authorize"
    await page.route('https://www.discogs.com/oauth/authorize?*', (route) => {
      const token = new URL(route.request().url()).searchParams.get('oauth_token');
      return route.fulfill({ contentType: 'text/html', body: `<a href="${baseURL}/api/auth/callback?oauth_token=${token}&oauth_verifier=ok">Authorize</a>` });
    });
    // Not page.goto: requests that follow a redirect are not intercepted and would reach the real Discogs
    const login = await page.request.get('/api/auth/login', { maxRedirects: 0 });
    await page.goto(login.headers().location);
    await page.getByRole('link', { name: 'Authorize' }).click();
    await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Account' }).click();
    await expect(page.getByText('mock-user')).toBeVisible();
    expect(await daysLeft(page)).toBeGreaterThan(390);
  });

  test('cancelling on Discogs returns to the guest view with a message', async ({ page }) => {
    await skipCollection(page);
    await page.goto('/api/auth/callback?denied=mock-request-token');
    await expect(message(page)).toContainText('Discogs was not connected');
    await expect(message(page).getByRole('link', { name: 'Log in with Discogs' })).toHaveAttribute('href', '/api/auth/login');
    await message(page).getByRole('link', { name: 'Dismiss' }).click();
    await expect(message(page)).toBeHidden();
  });

  test('a login that took too long says so instead of showing an error page', async ({ page }) => {
    await skipCollection(page);
    await page.goto('/api/auth/callback?oauth_token=old&oauth_verifier=ok');
    await expect(message(page)).toContainText('did not work');
  });
});

test('every visit extends the login', async ({ page, context, baseURL, username }) => {
  await context.clearCookies();
  await context.addCookies([{
    name: 'discogs_session', url: baseURL!, httpOnly: true, expires: Date.now() / 1000 + DAY,
    value: loginValue(username!),
  }]);
  await page.goto('/');
  await expect.poll(() => daysLeft(page)).toBeGreaterThan(390);
  expect((await session(page))!.httpOnly).toBe(true);
});

test('logging out returns to the homepage, and tells how to end the access on Discogs too', async ({ page, baseURL }) => {
  await page.goto('/genre');
  await page.getByRole('button', { name: 'Account' }).click();
  await skipCollection(page);
  await page.getByRole('button', { name: /Logout/ }).click();
  await expect(page).toHaveURL(`${baseURL}/?auth=logged-out`);
  await expect(message(page)).toContainText('still has access');
  await expect(message(page).getByRole('link', { name: 'Remove access on Discogs' })).toHaveAttribute('href', 'https://www.discogs.com/settings/applications');
  await expect(page.getByRole('banner').getByRole('button', { name: 'My records' })).toBeVisible();
  expect(await session(page)).toBeUndefined();
});

test('a login revoked on Discogs ends with a message', async ({ page, context, baseURL }) => {
  await context.addCookies([{
    name: 'discogs_session', url: baseURL!, httpOnly: true,
    value: loginValue('revoked-user', 'revoked'),
  }]);
  await page.goto('/genre');
  await expect(message(page)).toContainText('no longer valid');
  expect(await session(page)).toBeUndefined();
});

test.describe('the login cookie', () => {
  const ask = (request: APIRequestContext, value: string) =>
    request.get('/api/auth/me', { headers: { Cookie: `discogs_session=${value}` } });
  const newCookie = (headers: Record<string, string>) => headers['set-cookie']?.match(/discogs_session=([^;]*)/)?.[1];

  /** Logs in the way a visitor does. */
  async function logIn(request: APIRequestContext) {
    const login = await request.get('/api/auth/login', { maxRedirects: 0 });
    const token = new URL(login.headers().location).searchParams.get('oauth_token');
    const secret = login.headers()['set-cookie'].match(/discogs_request_token_secret=[^;]*/)![0];
    const callback = await request.get(`/api/auth/callback?oauth_token=${token}&oauth_verifier=ok`, { maxRedirects: 0, headers: { Cookie: secret } });
    return newCookie(callback.headers())!;
  }

  test('cannot be read', async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    const cookie = decodeURIComponent(await logIn(request));
    for (const text of ['mock-user', 'mock-access-token', 'mock-access-secret']) expect(cookie).not.toContain(text);
    await request.dispose();
  });

  test('cannot be changed', async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    const cookie = await logIn(request);
    const middle = Math.floor(cookie.length / 2);
    const changed = cookie.slice(0, middle) + (cookie[middle] === 'A' ? 'B' : 'A') + cookie.slice(middle + 1);
    // Without the cookies of the login itself
    const other = await playwright.request.newContext({ baseURL });
    expect(await (await ask(other, cookie)).json()).toEqual({ authenticated: true, username: 'mock-user' });
    const third = await playwright.request.newContext({ baseURL });
    expect(await (await ask(third, changed)).json()).toEqual({ authenticated: false });
    await Promise.all([request, other, third].map((context) => context.dispose()));
  });

  test('from before it was sealed still works, under the name Discogs has for it', async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    let answer = await ask(request, oldLoginValue('someone-else'));
    await expect(async () => {
      if (answer.status() === 429) answer = await ask(request, oldLoginValue('someone-else'));
      expect(answer.status()).toBe(200);
    }).toPass();
    expect(await answer.json()).toEqual({ authenticated: true, username: 'mock-user' });
    expect(decodeURIComponent(newCookie(answer.headers())!)).not.toContain('mock-token');
    await request.dispose();
  });

  test('with made-up names does not get around the limit on Discogs requests', async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    const names = Array.from({ length: 10 }, (_, i) => `made-up-${i}`);
    const answers = await Promise.all(names.map((name) =>
      request.get('/api/discogs/sync?page=1', { headers: { Cookie: `discogs_session=${oldLoginValue(name)}` } })));
    // At most one per second; a second can pass while these are under way
    expect(answers.filter((r) => r.ok()).length).toBeLessThanOrEqual(2);
    expect(answers.filter((r) => r.status() === 429).length).toBeGreaterThanOrEqual(8);
    await request.dispose();
  });

  test('from before it was sealed is kept when Discogs does not answer', async ({ playwright, baseURL }) => {
    const request = await playwright.request.newContext({ baseURL });
    const answer = await ask(request, oldLoginValue('someone', 'unlucky'));
    expect(answer.ok()).toBe(false);
    expect(newCookie(answer.headers())).toBeUndefined();
    await request.dispose();
  });

  test('from before it was sealed, and revoked since, ends with a message', async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'discogs_session', url: baseURL!, httpOnly: true, value: oldLoginValue('revoked-user', 'revoked') }]);
    await page.goto('/genre');
    await expect(message(page)).toContainText('no longer valid');
    expect(await session(page)).toBeUndefined();
  });
});

test('the old address leads to the new one', async ({ request }) => {
  const response = await request.get('/vault?a=1', { headers: { Host: 'discogs-insights.vercel.app' }, maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toBe('https://vinyl-pulse.app/vault?a=1');
});
