import { test as base, expect, type Page } from '@playwright/test';

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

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

export const test = base.extend<{ username: string | null }>({
  /**
   * Each test signs in as its own user. The server rate limit is per user, so tests can run in parallel.
   * Set to null for guest mode: all guests share one limit, so keep that to a single test.
   */
  username: async ({}, use, info) => {
    await use(`tester-${info.testId}-${info.retry}`);
  },
  page: async ({ page, context, username, baseURL }, use) => {
    if (username) {
      const session = JSON.stringify({ token: 'mock-token', secret: 'mock-secret', username });
      await context.addCookies([{ name: 'discogs_session', value: encodeURIComponent(session), url: baseURL!, httpOnly: true }]);
    }
    await isolate(page);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors, 'uncaught errors in the browser').toEqual([]);
  },
});

export { expect };
