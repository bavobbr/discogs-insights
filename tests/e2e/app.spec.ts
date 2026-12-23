import { test, expect } from './fixtures';
import { RECORDS, TOTAL } from './collection.mjs';

test('dashboard shows the whole collection, newest first', async ({ page, username }) => {
  await page.goto('/');
  const main = page.getByRole('main');
  await expect(main.getByText('SYNCED', { exact: true })).toBeVisible();
  await expect(main.getByText(String(RECORDS.length), { exact: true })).toBeVisible();

  const cards = main.getByRole('button', { name: 'Album art' });
  await expect(cards).toHaveCount(RECORDS.length);
  await expect(cards.first()).toContainText('Newest Arrival');

  // Signed-in users see their name in the profile menu
  await page.getByRole('button', { name: 'Account' }).click();
  await expect(page.getByText(username!)).toBeVisible();
});

test.describe('guest mode', () => {
  test.use({ username: null });

  test('guest sees the default library and can log in', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Log in with Discogs' })).toHaveAttribute('href', '/api/auth/login');
  });
});

test('record details open with market prices and close again', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Newest Arrival/ }).click();
  await expect(page.getByRole('heading', { name: 'Newest Arrival' })).toBeVisible();
  await expect(page.getByText('MOCK-107')).toBeVisible();
  await expect(page.getByText('€25.00')).toBeVisible();
  await page.getByRole('button', { name: 'CLOSE', exact: true }).last().click();
  await expect(page.getByText('RECORD INSIGHTS')).toBeHidden();
});

test('genre page ranks genres and opens their records', async ({ page }) => {
  await page.goto('/genre');
  const rock = page.getByRole('button', { name: /0[12]\s*Rock\s*3\s*records/i });
  await expect(rock).toBeVisible(); // shares first place with Electronic
  await rock.click();
  await expect(page.getByRole('heading', { name: 'Crate Digging' })).toBeVisible();
  await expect(page.getByText('1 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Next record' }).click();
  await expect(page.getByText('2 / 3')).toBeVisible();
  await page.getByRole('button', { name: 'Close overlay' }).click();
  await expect(page.getByRole('heading', { name: 'Crate Digging' })).toBeHidden();
});

test('artists page is reachable from the menu and crowns the top artist', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Top Artists' }).click();
  await expect(page).toHaveURL(/\/artists$/);
  await expect(page.getByRole('heading', { name: 'The Paper Suns', level: 2 })).toBeVisible();
  await expect(page.getByText(/^3\s*Pressings in collection/i)).toBeVisible();
  // Discogs' "(2)" suffix is stripped
  await expect(page.getByRole('heading', { name: 'Lantern Club', exact: true })).toBeVisible();
});

test('decades use the original release year, not the pressing year', async ({ page }) => {
  await page.goto('/decades');
  const golden = page.getByText('Golden Era').locator('xpath=ancestor::*[contains(@class,"cursor-pointer")]');
  // Two 1970s records, plus the 2015 reissue of a 1971 album once its master is looked up
  await expect(golden).toContainText('70s');
  await expect(golden).toContainText('3 ITEMS');
  // The undated record is not counted
  await expect(page.getByText(new RegExp(`^${RECORDS.length - 1}\\s*RECORDS$`))).toBeVisible();
});

test('vault scans every record and ranks them', async ({ page }) => {
  await page.goto('/vault');
  await expect(page.getByText('Archive Integrity')).toBeVisible();
  await expect(page.getByText('Archive Integrity')).toBeHidden({ timeout: 40_000 });

  const section = (name: string) =>
    page.getByRole('heading', { name, exact: true }).locator('xpath=../..');
  await expect(section('The Grails').getByRole('heading', { level: 3 }).first()).toHaveText('Midnight Cartography');
  await expect(section('The Grails').getByRole('heading', { level: 3 }).nth(1)).toHaveText('Concrete Garden');
  await expect(section('Most Coveted').locator('p').first()).toHaveText('Concrete Garden');
  await expect(section('Hidden Gems')).toContainText('Seven Small Rooms');

  const total = page.getByRole('region', { name: 'Collection total' });
  await expect(total).toContainText(TOTAL);
  await expect(total).toContainText('13 of 13 records');

  // Somebody asks 900 for a record that is worth 60: it counts for 60, and both are shown
  const overpriced = section('The Grails').getByRole('button', { name: /Slow Freight/ });
  await expect(overpriced).toContainText('€60');
  await expect(overpriced).toContainText('Cheapest seller asks €900');
  await overpriced.click();
  await expect(page.getByRole('dialog')).toContainText('€900.00');
  await expect(page.getByRole('dialog')).toContainText('counts for €60.00');
  await expect(page.getByRole('dialog').getByRole('link', { name: /sales history/i })).toHaveAttribute('href', 'https://www.discogs.com/sell/history/111');
  await page.keyboard.press('Escape');

  await section('The Grails').getByRole('button', { name: /Undated Tape/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Nobody is selling one');
  await expect(page.getByRole('dialog')).toContainText('€40.00');
});

test('persona page renders the generated profile', async ({ page }) => {
  // Gemini is never called: both persona endpoints are answered here
  await page.route('**/api/persona', (route) =>
    route.fulfill({
      json: {
        title: 'The Mock Archivist', description: 'A collection built entirely for testing.',
        microScenes: [{ id: 1, title: 'Fixture Folk', description: 'Quiet and repeatable.', tags: ['A'], color: 'primary' }],
        images: { male: null, female: null }, imagesReady: false, lastGenerated: new Date().toISOString(),
      },
    }));
  await page.route('**/api/persona/images', (route) => route.fulfill({ json: { images: { male: null, female: null } } }));

  await page.goto('/');
  await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Persona Profile' }).click();
  await page.getByRole('button', { name: 'Create my persona' }).click();
  await expect(page.getByRole('heading', { name: 'The Mock Archivist' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fixture Folk' })).toBeVisible();
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('bottom navigation moves between pages', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation').filter({ hasText: 'DECADES' });
    await nav.getByRole('link', { name: 'GENRE' }).click();
    await expect(page.getByRole('heading', { name: 'Genre Matrix' })).toBeVisible();
    await nav.getByRole('link', { name: 'DECADES' }).click();
    await expect(page.getByRole('heading', { name: 'Decade Heatmap' })).toBeVisible();
    await nav.getByRole('link', { name: 'THE VAULT' }).click();
    await expect(page.getByRole('heading', { name: 'The Vault', level: 1 })).toBeVisible();
  });
});

test('styles are applied', async ({ page }) => {
  // Catches a CSS build that silently drops theme tokens or responsive classes
  await page.goto('/');
  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', 'rgb(19, 19, 19)');
  await expect(body).toHaveCSS('color', 'rgb(229, 226, 225)');
  await expect(page.getByText('CRATE DIGGER DASHBOARD')).toHaveCSS('color', 'rgb(255, 181, 158)');
  await expect(page.getByRole('main')).toHaveCSS('max-width', '1152px');
  await expect(page.getByRole('heading', { name: 'Recent Additions' })).toHaveCSS('font-family', /Inter/);
  await expect(body).toHaveCSS('font-family', /Newsreader/);
});

test('login hands over to Discogs', async ({ request }) => {
  const res = await request.get('/api/auth/login', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers().location).toBe('https://www.discogs.com/oauth/authorize?oauth_token=mock-request-token');
});

test('API routes answer and reject bad input', async ({ request }) => {
  expect(await (await request.get('/api/auth/me')).json()).toEqual({ authenticated: false });
  expect((await request.get('/api/discogs/release/nope')).status()).toBe(400);
  expect((await request.get('/api/discogs/master/0')).status()).toBe(400);
  expect((await request.get('/robots.txt')).ok()).toBe(true);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('/vault');
  expect(sitemap).toContain('/then-and-now');
});
