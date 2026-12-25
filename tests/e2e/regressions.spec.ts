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
  await page.goto('/persona');
  await expect(page.getByRole('button', { name: 'Create my persona' })).toBeEnabled();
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

test('showing the login link does not start a Discogs login', async ({ page, context }) => {
  await context.clearCookies();
  // Answer the API here, so this does not share the guest rate limit with the guest mode test
  await page.route('**/api/discogs/**', (route) => route.fulfill({ status: 500, json: {} }));
  const logins: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/api/auth/login')) logins.push(r.url()); });
  await page.goto('/');
  await page.getByRole('main').getByRole('link', { name: 'Log in with Discogs' }).hover();
  await page.waitForTimeout(1000);
  expect(logins).toEqual([]);
});

test('share images render', async ({ request }) => {
  for (const type of ['collection', 'persona', 'default']) {
    const res = await request.get(`/api/og?type=${type}`);
    const body = await res.body();
    expect(body.subarray(1, 4).toString()).toBe('PNG');
    expect(body.length).toBeGreaterThan(5_000);
  }
});

test('bots may fetch the share image of every page', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  const rules = [...robots.matchAll(/^(Allow|Disallow): (\S+)/gm)].map(([, kind, path]) => ({ kind, path }));
  // The most specific rule wins
  const isAllowed = (path: string) => rules.filter((r) => path.startsWith(r.path)).sort((a, b) => b.path.length - a.path.length)[0]?.kind !== 'Disallow';
  expect(isAllowed('/api/discogs/sync')).toBe(false);

  for (const path of ['/', '/genre', '/artists', '/decades', '/then-and-now', '/vault', '/persona']) {
    const html = await (await request.get(path)).text();
    const image = new URL(html.match(/property="og:image" content="([^"]+)"/)![1].replaceAll('&amp;', '&'));
    expect(isAllowed(image.pathname), `${path}: ${image.pathname}`).toBe(true);
    expect((await request.get(image.pathname + image.search)).headers()['content-type']).toBe('image/png');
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
    if (response.status() === 429) return route.fulfill({ response }); // too soon after the last one: it is asked again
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
  await expect(page.getByRole('region', { name: 'Collection total' })).toContainText('€860'); // 610, and 250 for the second copy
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
  await page.getByRole('button', { name: 'Create my persona' }).click();
  await expect(page.getByRole('heading', { name: 'No signal' })).toBeVisible();
  await expect(page.getByText('Capturing the Pulse...')).toBeHidden();
});

test('desktop menu stays on one line while syncing', async ({ page }) => {
  // Hold the second page back, so the sync counter stays visible
  await page.route('**/api/discogs/sync?page=2&*', () => {});
  await page.goto('/');
  const header = page.getByRole('banner');
  await expect(header.getByText(/Collection.*\d+ ?\/ ?\d+/i).filter({ visible: true })).toBeVisible();
  for (const width of [1024, 1280, 1366, 1440, 1536, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const wrapped = await header.locator('nav a:visible, h1:visible, button:visible').evaluateAll((elements) =>
      elements.filter((el) => {
        const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(texts.currentNode);
          if (range.getClientRects().length > 1) return true; // one box per line of text
        }
        return false;
      }).map((el) => el.textContent));
    expect(wrapped, `wrapped at ${width}px`).toEqual([]);
    const inside = await header.evaluate((el) =>
      [...el.querySelectorAll('nav a, button')].every((x) => x.getBoundingClientRect().right <= document.documentElement.clientWidth));
    expect(inside, `fits at ${width}px`).toBe(true);
    // Exactly one of the two menus is shown
    await expect(page.getByRole('link', { name: /^(layers)?\s*decade/i })).toHaveCount(1);
  }
});

for (const path of ['/', '/genre', '/artists', '/decades', '/then-and-now', '/vault', '/persona']) {
  test(`${path} has a menu on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.getByRole('link', { name: /decades/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /persona/i })).toBeVisible();
  });
}

for (const width of [390, 1440]) {
  test(`sync strip does not cover the top of a page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/api/discogs/sync?page=2&*', () => {});
    for (const path of ['/', '/genre', '/decades', '/then-and-now', '/vault', '/persona']) {
      await page.goto(path);
      await expect(page.getByText(/Loading collection/)).toBeVisible();
      await expect(page.getByRole('main').getByText(/\w/).first()).toBeVisible();
      const gap = await page.evaluate(() => {
        const texts = document.createTreeWalker(document.querySelector('main')!, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let top = Infinity;
        while (texts.nextNode()) {
          range.selectNodeContents(texts.currentNode);
          const box = range.getBoundingClientRect();
          if (box.height > 0) top = Math.min(top, box.top);
        }
        return top - document.querySelector('header')!.getBoundingClientRect().bottom;
      });
      expect.soft(gap, path).toBeGreaterThanOrEqual(4);
    }
  });
}

test('homepage covers are in color, and turn black and white on hover', async ({ page }) => {
  await page.goto('/');
  const cover = page.getByRole('main').getByRole('img', { name: 'Album art' }).first();
  await expect(cover).toBeVisible();
  await expect(cover).toHaveCSS('filter', /^(none|grayscale\(0\))$/);
  await cover.hover({ force: true });
  await expect(cover).toHaveCSS('filter', 'grayscale(1)');
  await page.mouse.move(0, 0);
  await expect(cover).toHaveCSS('filter', /^(none|grayscale\(0\))$/);
});

/** Texts on the page that are pure white, also when partly transparent. */
const pureWhiteTexts = (page: Page) => page.evaluate(() => {
  const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const found = new Set<string>();
  while (texts.nextNode()) {
    const el = texts.currentNode.parentElement!;
    if (!texts.currentNode.textContent!.trim() || !el.getClientRects().length) continue;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = getComputedStyle(el).color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    if (a > 0 && Math.min(r, g, b) >= 250) found.add(texts.currentNode.textContent!.trim());
  }
  return [...found];
});

test('no text is pure white', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('main').getByRole('button', { name: /Newest Arrival/ }).click();
  await expect(page.getByText('Record Insights')).toBeVisible();
  expect.soft(await pureWhiteTexts(page), 'homepage and record details').toEqual([]);

  await page.goto('/artists');
  await expect(page.getByText('The Inner Circle')).toBeVisible();
  expect.soft(await pureWhiteTexts(page), 'artists').toEqual([]);

  await page.goto('/genre');
  await page.getByRole('button', { name: /0[12]\s*Rock\s*3\s*records/i }).click();
  await expect(page.getByRole('link', { name: 'Discogs Info' })).toBeVisible();
  expect.soft(await pureWhiteTexts(page), 'genre and crate digging').toEqual([]);

  await page.goto('/then-and-now');
  await expect(page.getByRole('table')).toBeVisible();
  expect.soft(await pureWhiteTexts(page), 'then and now').toEqual([]);

  await page.goto('/vault');
  await expect(page.getByText('Label Constellation')).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });
  expect.soft(await pureWhiteTexts(page), 'vault').toEqual([]);
});

test.describe('with an account in pounds', () => {
  test.use({ username: 'pound-user' });

  test('prices are in pounds, and not compared with suggestions in euros', async ({ page }) => {
    const checks: string[] = [];
    page.on('request', (r) => { if (/\/price\/|type=price/.test(r.url())) checks.push(r.url()); });
    await page.goto('/vault');
    await expect(page.getByText('Archive Integrity')).toBeVisible();
    await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });
    // All that is for sale, 900 included. Record 108 is not.
    await expect(page.getByRole('region', { name: 'Collection total' })).toContainText('£1,410');
    await expect(page.getByRole('region', { name: 'Collection total' })).toContainText('12 of 13 records');
    await expect(page.getByRole('main').getByText(/^[$€]/)).toHaveCount(0);

    // The window of a record shows what the scan already found
    await page.getByRole('heading', { name: 'Midnight Cartography', level: 3 }).click();
    await expect(page.getByRole('dialog').getByText('£250.00')).toBeVisible();
    expect(checks).toEqual([]);
  });
});

test('clicking beside a window closes it', async ({ page }) => {
  await page.goto('/decades');
  const golden = page.getByRole('button', { name: /Golden Era/ });
  await expect(golden).toContainText('3 ITEMS');
  await golden.click();
  await expect(page.getByText('Crate Digging')).toBeVisible();
  await page.mouse.click(15, 400);
  await expect(page.getByText('Crate Digging')).toBeHidden();

  await page.getByRole('button', { name: 'About Vinyl Pulse' }).click();
  await expect(page.getByText('Made by')).toBeVisible();
  await page.mouse.click(15, 400);
  await expect(page.getByText('Made by')).toBeHidden();
});

test('artists are described by their own genres', async ({ page }) => {
  await page.goto('/artists');
  const row = page.getByRole('heading', { name: 'Kofi Lane' }).locator('xpath=..');
  await expect(row).toContainText('Reggae');
  await expect(page.getByText(/Experimental|last play|bpm/)).toHaveCount(0);
});

test('nobody can put their own text or picture on a share image', async ({ request }) => {
  const card = async (query: string) => {
    const response = await request.get(`/api/og?${query}`);
    expect(response.status(), query).toBe(200);
    return response.body();
  };
  const forged = 'title=Forged&description=Forged&image=https%3A%2F%2Fexample.com%2Fforged.png';
  const site = await card('');
  const vault = await card('type=vault');
  expect(vault.equals(site)).toBe(false);
  expect((await card(`type=vault&${forged}`)).equals(vault)).toBe(true);
  for (const type of ['unknown', 'constructor']) expect((await card(`type=${type}&${forged}`)).equals(site), type).toBe(true);
});

test.describe('sharing a persona', () => {
  test.beforeEach(async ({ page }) => {
    // This server has no personas (see persona.spec.ts), so any real share image will do
    await page.route('**/api/persona/card', async (route) => route.fulfill({ response: await route.fetch({ url: new URL('/api/og', route.request().url()).href }) }));
    await page.route('**/api/persona', (route) => route.fulfill({
      json: {
        title: 'The Mock Archivist', description: 'A collection built for testing.', microScenes: [],
        images: { male: null, female: null }, imagesReady: true, lastGenerated: new Date().toISOString(),
      },
    }));
    await page.route('**/api/persona/images', (route) => route.fulfill({ json: { images: { male: null, female: null } } }));
  });

  test('saves an image where the browser cannot share files', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
    await page.goto('/persona');
    await page.getByRole('button', { name: 'Create my persona' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Share identity' }).click();
    expect((await download).suggestedFilename()).toBe('vinyl-pulse-persona.png');
    await expect(page.getByRole('button', { name: 'Image saved' })).toBeVisible();
  });

  test('opens the share menu where there is one', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { value: () => true });
      Object.defineProperty(navigator, 'share', {
        value: async ({ files, text }: ShareData) => { document.title = `${files![0].type} ${files![0].size > 5000} ${text}`; },
      });
    });
    await page.goto('/persona');
    await page.getByRole('button', { name: 'Create my persona' }).click();
    await page.getByRole('button', { name: 'Share identity' }).click();
    await expect(page).toHaveTitle(/^image\/png true .*The Mock Archivist/);
  });
});
