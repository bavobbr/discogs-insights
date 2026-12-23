import type { Page } from '@playwright/test';
import type { DiscogsRelease } from '../../src/lib/discogs';
import { test, expect } from './fixtures';

const PATH = '/then-and-now';
const dialog = (page: Page) => page.getByRole('dialog');

/** Replaces the whole collection with copies of Glass Harbour (originally from 1971), one per change. */
async function useCopies(page: Page, changes: { year?: number; added?: string }[]) {
  await page.route('**/api/discogs/sync?*', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    const template: DiscogsRelease = body.releases[0];
    const releases = changes.map(({ year = 1971, added = '2024-05-05T12:00:00-08:00' }, i) => ({
      ...template, id: 7000 + i, instance_id: 7000 + i, date_added: added,
      basic_information: { ...template.basic_information, id: 7000 + i, master_id: 501, year, title: `Copy ${i}` },
    }));
    await route.fulfill({ response, json: { ...body, pagination: { ...body.pagination, items: releases.length, pages: 1, urls: {} }, releases } });
  });
}

test('is reachable from the menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Then & Now' }).click();
  await expect(page).toHaveURL(new RegExp(`${PATH}$`));
  await expect(page.getByRole('heading', { name: 'Then & Now', level: 2 })).toBeVisible();
});

test('compares the first and the latest year that say enough', async ({ page }) => {
  await page.goto(PATH);
  // 2025 has a single record, too few to call it a taste. Glass Harbour counts for 1971, not for its 2015 pressing.
  await expect(page.getByRole('button', { name: /Then.*2023.*90s.*40%/i })).toBeVisible();
  const now = page.getByRole('button', { name: /Now.*2024.*70s.*50%/i });
  await expect(now).toBeVisible();
  await now.click();
  await expect(dialog(page)).toContainText('1 / 3');
});

test('taste shift shows each year in shares per original decade', async ({ page }) => {
  await page.goto(PATH);
  const row = (year: string) => page.getByRole('table').getByRole('row', { name: new RegExp(`^${year}`) });
  // The undated record is not part of the 6
  await expect(row('2024')).toContainText('6');
  await expect(row('2024').getByRole('button', { name: '2024, 1970s: 3 of 6 records' })).toContainText('50');
  await expect(row('2025').getByRole('button', { name: '2025, 2020s: 1 of 1 records' })).toContainText('100');
  // Newest year on top
  await expect(page.getByRole('table').locator('tbody tr').first()).toContainText('2025');

  await row('2024').getByRole('button', { name: /1980s/ }).click();
  await expect(dialog(page)).toContainText('1 / 2');
});

test('a collection from a single year has nothing to compare yet', async ({ page }) => {
  await useCopies(page, [{}, {}]);
  await page.goto(PATH);
  await expect(page.getByText(/one year of digging/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Now/ })).toBeHidden();
});

test('time travellers are ranked by the years between the music and the pressing', async ({ page }) => {
  await page.goto(PATH);
  const row = page.getByRole('button', { name: /Glass Harbour.*1971.*2015.*44/ });
  await expect(row).toBeVisible();
  await row.click();
  await expect(dialog(page)).toContainText('Record Insights', { ignoreCase: true });
});

test('time travellers are grouped by age, edges included', async ({ page }) => {
  // A pressing "before" the original is a mistake in the data, not a journey through time
  await useCopies(page, [1970, 1971, 1972, 1980, 1981, 2000, 2001, 0].map(year => ({ year })));
  await page.goto(PATH);
  const tile = (name: string) => page.getByRole('button', { name });
  await expect(tile('Same year: 2 records')).toBeVisible();
  await expect(tile('1 to 9 years later: 2 records')).toBeVisible();
  await expect(tile('10 to 29 years later: 2 records')).toBeVisible();
  await expect(tile('30+ years later: 1 records')).toBeVisible();
  await tile('30+ years later: 1 records').click();
  await expect(dialog(page)).toContainText('Copy 6');
});

test.describe('anniversaries', () => {
  test('show the round birthdays of this year, and of the next', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
    await page.goto(PATH);
    const section = page.getByRole('region', { name: 'Anniversaries' });
    await expect(section.getByRole('button', { name: '2026', pressed: true })).toBeVisible();
    await expect(section.getByRole('button', { name: /40 years.*1986.*1 record/i })).toBeVisible();
    await section.getByRole('button', { name: /30 years.*1996/i }).click();
    await expect(dialog(page)).toContainText('Dub Meridian');
    await page.keyboard.press('Escape');

    await section.getByRole('button', { name: '2027' }).click();
    await expect(section.getByText(/no round birthdays in 2027/i)).toBeVisible();
  });

  test('look ahead to next year when this one is almost over', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-12-10T12:00:00'));
    await page.goto(PATH);
    const section = page.getByRole('region', { name: 'Anniversaries' });
    await expect(section.getByRole('button', { name: '2028', pressed: true })).toBeVisible();
    // The oldest first
    await expect(section.getByRole('button', { name: /years/i })).toHaveText([/70[^]*1958/, /50[^]*1978/]);
  });
});

test('fits on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(PATH);
  await expect(page.getByRole('table')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // The icon font is not loaded in tests; without it an icon is as wide as its name
  await page.addStyleTag({ content: '.material-symbols-outlined { width: 24px; overflow: hidden }' });
  const labels = await page.locator('nav:visible a > span:last-child').evaluateAll((spans) => spans.map(s => s.getBoundingClientRect().toJSON()));
  expect(labels).toHaveLength(7);
  labels.forEach((label, i) => {
    expect(label.left, `label ${i}`).toBeGreaterThanOrEqual(i ? labels[i - 1].right + 2 : 0);
    expect(label.right, `label ${i}`).toBeLessThanOrEqual(360);
  });
});
