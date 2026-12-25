import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { RECORDS } from './collection.mjs';

// What leaves the site, and when.

const PERSONA = {
  title: 'The Mock Archivist', description: 'A collection built for testing.', microScenes: [],
  signatureRecordId: 104, signatureRecord: { artist: 'Ada Voss', title: 'Midnight Cartography' },
  images: { male: null, female: null }, imagesReady: true, lastGenerated: new Date().toISOString(),
};

/** Answers the persona endpoints, and keeps count of the calls. Both end up at Google Gemini. */
async function mockPersona(page: Page) {
  const calls: string[] = [];
  await page.route(/\/api\/persona/, (route) => {
    calls.push(route.request().url());
    return route.fulfill({ json: route.request().url().endsWith('/images') ? { images: PERSONA.images } : PERSONA });
  });
  return calls;
}

test('nothing goes to Gemini until the visitor agrees', async ({ page }) => {
  const calls = await mockPersona(page);
  await page.goto('/persona');
  const create = page.getByRole('button', { name: 'Create my persona' });
  await expect(create).toBeEnabled();
  await expect(page.getByRole('main')).toContainText('Google Gemini');
  await page.waitForTimeout(1500);
  expect(calls).toEqual([]);

  await create.click();
  await expect(page.getByRole('heading', { name: PERSONA.title })).toBeVisible();
  expect(calls.length).toBeGreaterThan(0);
});

test('analytics learns neither who you are nor what you own', async ({ page, username }) => {
  await mockPersona(page);
  // Reading a record's page on Discogs is not part of this test
  await page.addInitScript(() => addEventListener('click', (e) => {
    if ((e.target as Element).closest('a[href*="discogs.com"]')) e.preventDefault();
  }));
  const sent = () => page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: IArguments[] }).dataLayer.map(args => [...args])));
  const expectAnonymous = async (event: string) => {
    await expect.poll(sent).toContain(event);
    const events = await sent();
    expect(events).not.toContain(username!);
    for (const { id, title, artist } of RECORDS) {
      expect(events).not.toContain(title);
      expect(events).not.toContain(artist);
      expect(events).not.toMatch(new RegExp(`\\b${id}\\b`));
    }
  };

  await page.goto('/persona');
  await page.getByRole('button', { name: 'Create my persona' }).click();
  await page.getByRole('button', { name: /Midnight Cartography/ }).click();
  await page.getByRole('link', { name: 'Discogs Info' }).click();
  await expectAnonymous('discogs_link_click');
  await expectAnonymous('persona_generated');
  await expectAnonymous('crate_dig_open');

  await page.goto('/');
  await page.getByRole('button', { name: /Newest Arrival/ }).click();
  await expectAnonymous('record_detail_open');

  await page.goto('/vault');
  await page.getByRole('button', { name: /Seven Small Rooms/ }).first().click({ timeout: 30_000 });
  await expectAnonymous('vault_record_open');
});

test('portraits that somebody else is waiting for are asked for again', async ({ page }) => {
  await mockPersona(page);
  await page.route('**/api/persona', (route) => route.fulfill({ json: { ...PERSONA, imagesReady: false } }));
  let asked = 0;
  await page.route('**/api/persona/images', (route) => ++asked === 1
    ? route.fulfill({ status: 409, json: { error: 'Already being made' } })
    : route.fulfill({ json: { images: { male: '/images/persona/cache/x_male.png', female: null } } }));
  await page.goto('/persona');
  await page.getByRole('button', { name: 'Create my persona' }).click();
  await expect(page.getByRole('img', { name: 'Masculine Identity' })).toBeVisible();
});
