import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

// Visitors who are not logged in see the demo collection. They should know that, and how to see their own.

/** The page of a guest, but on the test user's own rate limit instead of the one all guests share. */
const visitAsGuest = (page: Page) => page.route('**/api/auth/me', (route) => route.fulfill({ json: { authenticated: false } }));

const PAGES = ['/genre', '/artists', '/decades', '/then-and-now', '/vault', '/persona'];
const demoNote = (page: Page) => page.getByRole('note', { name: 'Demo collection' });
const headerLink = (page: Page) => page.getByRole('banner').getByRole('link', { name: 'Connect Discogs' });

test('the homepage tells guests whose records these are, and how to see their own', async ({ page }) => {
  await visitAsGuest(page);
  await page.goto('/');
  const intro = page.getByRole('region', { name: 'Demo collection' });
  await expect(intro.getByRole('heading')).toContainText(/Bavo.s records/i);
  await expect(intro).toContainText(/only reads/i);
  await expect(intro.getByRole('link', { name: 'Connect Discogs' })).toHaveAttribute('href', '/api/auth/login');
  await expect(headerLink(page)).toBeVisible();

  await intro.getByRole('link', { name: 'Look around first' }).click();
  await expect(page.getByText('Total Collection')).toBeInViewport();
});

for (const path of PAGES) {
  test(`${path} says it shows a demo, and leads back here after connecting`, async ({ page }) => {
    await visitAsGuest(page);
    await page.goto(path);
    await expect(demoNote(page)).toContainText('Bavo');
    const login = `/api/auth/login?from=${encodeURIComponent(path)}`;
    await expect(demoNote(page).getByRole('link')).toHaveAttribute('href', login);
    await expect(headerLink(page)).toHaveAttribute('href', login);
  });
}

test('the persona a guest creates is not called theirs', async ({ page }) => {
  await visitAsGuest(page);
  await page.goto('/persona');
  await expect(page.getByRole('button', { name: "Create Bavo's persona" })).toBeEnabled();
  await expect(page.getByRole('heading', { name: 'your records' })).toBeHidden();
});

test('someone who is logged in sees none of it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Album art' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Account' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Demo collection' })).toBeHidden();
  await expect(headerLink(page)).toBeHidden();
  await page.goto('/then-and-now');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(demoNote(page)).toBeHidden();
});

test('the menu bar has room for the button', async ({ page }) => {
  await visitAsGuest(page);
  await page.goto('/then-and-now');
  await expect(headerLink(page)).toBeVisible();
  await page.addStyleTag({ content: '.material-symbols-outlined { width: 24px; overflow: hidden }' }); // no icon font in tests
  for (const width of [360, 390, 768, 1280, 1366, 1536, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await page.getByRole('banner').evaluate((header) => {
      const boxes = [...header.querySelectorAll('h1, nav a, button, a[href^="/api/auth/login"]')]
        .filter(e => e.getClientRects().length).map(e => ({ text: e.textContent, box: e.getBoundingClientRect() }))
        .sort((a, b) => a.box.left - b.box.left);
      return boxes.filter(({ box }, i) => box.right > innerWidth || (i > 0 && box.left < boxes[i - 1].box.right - 0.5)).map(b => b.text);
    });
    expect(problems, `at ${width}px`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}px`).toBeLessThanOrEqual(width);
  }
});

test.describe('login', () => {
  /** Logs in like the browser does, and returns where that ends. */
  async function connect(page: Page, from: string) {
    await page.context().clearCookies();
    const login = await page.request.get(`/api/auth/login?from=${encodeURIComponent(from)}`, { maxRedirects: 0 });
    const token = new URL(login.headers().location).searchParams.get('oauth_token');
    const back = await page.request.get(`/api/auth/callback?oauth_token=${token}&oauth_verifier=ok`, { maxRedirects: 0 });
    return back.headers().location;
  }

  test('returns to the page it was started from', async ({ page }) => {
    expect(await connect(page, '/then-and-now')).toBe('/then-and-now?oauth_success=1');
  });

  test('never leads to another site', async ({ page }) => {
    for (const from of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '/vault?x=//evil.example', '/api/auth/logout', '']) {
      expect(await connect(page, from), JSON.stringify(from)).toBe('/?oauth_success=1');
    }
  });
});
