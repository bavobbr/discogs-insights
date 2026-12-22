import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

const cards = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Album art' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Search your collection' });

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(cards(page)).toHaveCount(RECORDS.length);
});

test('finds records by artist, title or label, in any order and case', async ({ page }) => {
  await search(page).fill('voss');
  await expect(cards(page)).toHaveCount(2);
  await expect(page.getByText('2 records found')).toBeVisible();
  await search(page).fill('garden ADA');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page)).toContainText('Concrete Garden');
  await search(page).fill('tidewater');
  await expect(cards(page)).toHaveCount(3);
  await search(page).fill('  ');
  await expect(cards(page)).toHaveCount(RECORDS.length);
  await expect(page.getByRole('heading', { name: 'Recent Additions' })).toBeVisible();
});

test('ignores accents', async ({ page }) => {
  await search(page).fill('mirö okáfor');
  await expect(cards(page)).toHaveCount(1);
});

test('filters by genre and by original decade, together with the search', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Genre' }).selectOption('Rock');
  await expect(cards(page)).toHaveCount(3);
  // One of them is a 2015 pressing of a 1971 album
  await page.getByRole('combobox', { name: 'Decade' }).selectOption('1970s');
  await expect(cards(page)).toHaveCount(3);
  await search(page).fill('glass');
  await expect(cards(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(cards(page)).toHaveCount(RECORDS.length);
  await expect(search(page)).toHaveValue('');
});

test('says so when nothing matches', async ({ page }) => {
  await search(page).fill('zzz');
  await expect(cards(page)).toHaveCount(0);
  await expect(page.getByText('No records found')).toBeVisible();
});

test('a found record opens', async ({ page }) => {
  await search(page).fill('newest');
  await cards(page).click();
  await expect(page.getByText('MOCK-107')).toBeVisible();
});
