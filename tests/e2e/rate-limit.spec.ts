import { test, expect } from './fixtures';

// Discogs allows about one request per second. Several visitors, or tabs, can ask at the same moment.

for (const [store, baseURL] of [['the server itself', 'http://127.0.0.1:3100'], ['the shared store', 'http://127.0.0.1:3101']]) {
  test.describe(`remembered by ${store}`, () => {
    test.use({ baseURL });

    test('of requests at the same moment, only one reaches Discogs', async ({ page }) => {
      const ask = async () => {
        const response = await page.request.get('/api/discogs/sync?page=1');
        return { status: response.status(), body: await response.json() };
      };
      await ask(); // the first request to a route is slower, which would spread the others out
      await page.waitForTimeout(1100);

      for (let round = 1; round <= 3; round++) {
        const answers = await Promise.all(Array.from({ length: 6 }, ask));
        expect(answers.map((a) => a.status).sort(), `round ${round}`).toEqual([200, 429, 429, 429, 429, 429]);
        const refused = answers.find((a) => a.status === 429)!;
        await page.waitForTimeout(refused.body.retryAfterMs); // after the time it asks for, the next one gets through
      }
    });
  });
}
