import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

// Collections above the limit (DEV_LIMIT) are cut off. People have to know, or every number looks wrong.

test.describe('above the limit', () => {
  test.use({ baseURL: 'http://127.0.0.1:3102' }); // shows 4 records at most

  test('only the newest records are shown, and the pages say so', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
    await expect(page.getByRole('main').getByRole('button', { name: 'Album art' })).toHaveCount(4);
    for (const path of ['/', '/genre', '/artists', '/decades', '/then-and-now', '/vault']) {
      await page.goto(path);
      await expect(page.getByRole('note', { name: 'Part of the collection' }), path).toContainText(`the newest 4 of ${RECORDS.length} records`, { timeout: 20_000 });
    }
  });
});

test('a complete collection has no such note', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main').getByText('SYNCED', { exact: true })).toBeVisible();
  await expect(page.getByRole('note')).toHaveCount(0);
});
