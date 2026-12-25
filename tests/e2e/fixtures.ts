import { test as base, expect, type Page } from '@playwright/test';
import { sealSession } from '../../src/lib/sessionCookie';
import { prices } from './collection.mjs';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** The login cookie as the app itself writes it. The secret is in playwright.config.ts. */
export const loginValue = (username: string, token = 'mock-token') =>
  sealSession({ token, secret: 'mock-secret', username }, 'mock-secret');
export const loginCookie = (username: string, token?: string) => `discogs_session=${loginValue(username, token)}`;

/** The cookie as it was until December 2026: readable, and anyone could write one. */
export const oldLoginValue = (username: string, token = 'mock-token') =>
  encodeURIComponent(JSON.stringify({ token, secret: 'mock-secret', username }));

/**
 * Keeps a page offline (only the app itself is reachable; images become one pixel)
 * and fails the test if the app throws in the browser.
 */
async function isolate(page: Page) {
  await page.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => route.abort(),
  );
  await page.route('**/_next/image?*', (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
}

export const test = base.extend<{ username: string | null; scanPrices: boolean }>({
  /**
   * Prices are looked up with the site's own token, so all tests share one rate limit for them.
   * That is why the browser gets them at once, unless a test is about the lookup itself.
   */
  scanPrices: [false, { option: true }],
  /**
   * Each test signs in as its own user. The server rate limit is per user, so tests can run in parallel.
   * Set to null for guest mode: all guests share one limit, so keep that to a single test.
   */
  username: async ({}, use, info) => {
    await use(`tester-${info.testId}-${info.retry}`);
  },
  page: async ({ page, context, username, scanPrices, baseURL }, use) => {
    if (username) {
      await context.addCookies([{ name: 'discogs_session', value: loginValue(username), url: baseURL!, httpOnly: true }]);
    }
    await isolate(page);
    if (!scanPrices) await page.route('**/api/discogs/cached?type=price*', (route) => route.fulfill({ json: prices() }));
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors, 'uncaught errors in the browser').toEqual([]);
  },
});

export { expect };
