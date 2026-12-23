import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

// Everything here is done without a mouse.

const dialog = (page: Page) => page.getByRole('dialog');
const cards = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Album art' });

/** Has the vault find all its details at once, instead of scanning record by record. */
const skipVaultScan = (page: Page) => page.route('**/api/discogs/cached?type=release*', (route) => route.fulfill({
  json: Object.fromEntries(RECORDS.map((r) => [r.id, {
    id: r.id, lowest_price: r.price, currency: 'EUR', country: r.country, fetchedAt: Date.now(),
    community: { have: r.have, want: r.want, rating: { count: 1, average: 4 } },
  }])),
}));

const PERSONA = {
  title: 'The Mock Archivist', description: 'A collection built for testing.', microScenes: [],
  signatureRecordId: 104, signatureRecord: { artist: 'Ada Voss', title: 'Midnight Cartography' },
  images: { male: null, female: null }, imagesReady: true, cached: true, lastGenerated: new Date().toISOString(),
};

const READY: Record<string, string> = {
  '/': 'Newest Arrival', '/genre': 'Dominant Genre', '/artists': 'Kofi Lane', '/decades': '3 ITEMS',
  '/then-and-now': 'Taste Shift', '/vault': 'Seven Small Rooms', '/persona': 'Signature Record',
};

for (const [path, text] of Object.entries(READY)) {
  test(`everything clickable on ${path} can be reached with Tab`, async ({ page }) => {
    await skipVaultScan(page);
    await page.route('**/api/persona', (route) => route.fulfill({ json: PERSONA }));
    await page.goto(path);
    if (path === '/persona') await page.getByRole('button', { name: 'Create my persona' }).click();
    await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
    // The genre wheel is drawn; its legend offers the same choices
    const unreachable = await page.locator('[class*="cursor-pointer"]:not(svg *)').evaluateAll((elements) => elements
      .filter((e) => !e.closest('a[href], button, input, select, [role="button"][tabindex="0"]'))
      .map((e) => e.textContent?.trim().slice(0, 40)));
    expect(unreachable).toEqual([]);
  });
}

test('a crate opens with Enter, flips with the arrow keys and closes with Escape', async ({ page }) => {
  await page.goto('/decades');
  const golden = page.getByRole('button', { name: /Golden Era/ });
  await expect(golden).toContainText('3 ITEMS');
  await golden.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('1 / 3');
  await page.keyboard.press('ArrowRight');
  await expect(dialog(page)).toContainText('2 / 3');
  await page.keyboard.press('ArrowLeft');
  await expect(dialog(page)).toContainText('1 / 3');

  // The buttons keep the focus, so they can be pressed again and again
  const next = dialog(page).getByRole('button', { name: 'Next record' });
  await next.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('2 / 3');
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('3 / 3');

  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(golden).toBeFocused();
});

test('a record window keeps the focus inside and gives it back', async ({ page }) => {
  await page.goto('/');
  await expect(cards(page)).toHaveCount(RECORDS.length);
  await cards(page).nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    // Focus may pass through the browser's own buttons, but never through the page behind the window
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest('dialog'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(cards(page).nth(1)).toBeFocused();
});

test('vault records open with Space', async ({ page }) => {
  await skipVaultScan(page);
  await page.goto('/vault');
  const coveted = page.getByRole('button', { name: /Concrete Garden.*DEMAND/ });
  await coveted.focus();
  await page.keyboard.press('Space');
  await expect(dialog(page)).toContainText('MOCK-105');
});

test('genres and styles can be explored and left again', async ({ page }) => {
  await page.goto('/genre');
  const rock = page.getByRole('button', { name: /^Rock \(/ });
  await rock.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Back to genres/i })).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  // Escape closed the crate only. The next one goes back to the genres.
  await expect(page.getByRole('button', { name: /Back to genres/i })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(rock).toBeFocused();
});

test('explanations show when their button has the focus', async ({ page }) => {
  await page.goto('/genre');
  const explanation = page.getByText('ranked by total count').locator('xpath=..');
  await expect(explanation).toHaveCSS('opacity', '0');
  await page.keyboard.press('Tab'); // so the browser knows a keyboard is in use
  await page.getByRole('button', { name: 'More info' }).first().focus();
  await expect(explanation).toHaveCSS('opacity', '1');
});

test('the account menu closes with Escape or by moving on', async ({ page }) => {
  await page.goto('/');
  const account = page.getByRole('button', { name: 'Account' });
  const logout = page.getByRole('button', { name: /Logout/ });
  await account.focus();
  await page.keyboard.press('Enter');
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(logout).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(logout).toBeHidden();
  await expect(account).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(logout).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(logout).toBeHidden();
});

test('the About window closes with Escape and gives the focus back', async ({ page }) => {
  await page.goto('/');
  const about = page.getByRole('button', { name: 'About Vinyl Pulse' });
  await about.focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toContainText('Made by');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(about).toBeFocused();
});

test('the first Tab offers to skip the menu', async ({ page }) => {
  await page.goto('/');
  await expect(cards(page)).toHaveCount(RECORDS.length);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeInViewport();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('searchbox')).toBeFocused();
});

test('/ jumps to the search field and Escape clears it', async ({ page }) => {
  await page.goto('/');
  await expect(cards(page)).toHaveCount(RECORDS.length);
  const search = page.getByRole('searchbox');
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await page.keyboard.type('a/b');
  await expect(search).toHaveValue('a/b');
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');

  // Not while a window is open
  await cards(page).first().focus();
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('/');
  await expect(search).not.toBeFocused();
});
