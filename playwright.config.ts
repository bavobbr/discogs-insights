import { defineConfig, devices } from '@playwright/test';

const APP_PORT = 3100;
const MOCK_PORT = 4010;

/**
 * Runs the production build against a fake Discogs API (tests/e2e/mock-discogs.mjs).
 * No real Discogs, Gemini or analytics traffic, and no credentials needed.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 4,
  timeout: 60_000,
  expect: { timeout: 15_000 }, // the app itself spaces Discogs calls 1.2s apart
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    baseURL: `http://127.0.0.1:${APP_PORT}`,
    trace: 'retain-on-failure',
  },
  // Wait for output instead of a URL: Playwright first probes a URL to see if it is taken,
  // and on WSL2 connecting to a recently closed port hangs for over two minutes.
  webServer: [
    {
      command: 'node tests/e2e/mock-discogs.mjs',
      wait: { stdout: /mock discogs ready/ },
      env: { MOCK_DISCOGS_PORT: String(MOCK_PORT) },
    },
    {
      command: `npm run build && npm run start -- -p ${APP_PORT}`,
      wait: { stdout: /Ready in/ },
      timeout: 180_000,
      env: {
        // These win over .env.local
        DISCOGS_API_URL: `http://127.0.0.1:${MOCK_PORT}/run-${Date.now()}`,
        DISCOGS_PAT: 'mock-pat',
        DISCOGS_USERNAME: 'mock-guest',
        DISCOGS_CONSUMER_KEY: 'mock-key',
        DISCOGS_CONSUMER_SECRET: 'mock-secret',
        DEV_LIMIT: '',
        GEMINI_KEY: '',
        KV_REST_API_URL: '',
      },
    },
  ],
});
