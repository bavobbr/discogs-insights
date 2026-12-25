import { defineConfig, devices } from '@playwright/test';

const APP_PORT = 3100;
const CACHED_APP_PORT = 3101;
const LIMITED_APP_PORT = 3102;
const PERSONA_APP_PORT = 3103;
const MOCK_PORT = 4010;
const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;

// These win over .env.local
const appEnv = {
  DISCOGS_API_URL: `${MOCK_URL}/plain`,
  DISCOGS_PAT: 'mock-pat',
  DISCOGS_USERNAME: 'mock-guest',
  DISCOGS_CONSUMER_KEY: 'mock-key',
  DISCOGS_CONSUMER_SECRET: 'mock-secret',
  DEV_LIMIT: '',
  GEMINI_KEY: '',
  KV_REST_API_URL: '',
  KV_REST_API_TOKEN: '',
};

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
      env: appEnv,
    },
    // The same build with the shared server cache switched on, as in production (see server-cache.spec.ts)
    {
      command: `npm run start -- -p ${CACHED_APP_PORT}`,
      wait: { stdout: /Ready in/ },
      env: {
        ...appEnv,
        DISCOGS_API_URL: `${MOCK_URL}/cached`,
        KV_REST_API_URL: `${MOCK_URL}/kv`,
        KV_REST_API_TOKEN: 'mock-token',
      },
    },
    // The same build with a limit on the size of a collection (see large-collection.spec.ts)
    {
      command: `npm run start -- -p ${LIMITED_APP_PORT}`,
      wait: { stdout: /Ready in/ },
      env: { ...appEnv, DEV_LIMIT: '4' },
    },
    // The same build with a fake Gemini, and few personas a day (see persona.spec.ts)
    {
      command: `npm run start -- -p ${PERSONA_APP_PORT}`,
      wait: { stdout: /Ready in/ },
      env: {
        ...appEnv,
        DISCOGS_API_URL: `${MOCK_URL}/persona`,
        GEMINI_KEY: 'mock-gemini-key',
        GEMINI_API_URL: `${MOCK_URL}/gemini`,
        KV_REST_API_URL: `${MOCK_URL}/kv`,
        KV_REST_API_TOKEN: 'mock-token',
        PERSONA_DAILY_LIMIT: '16',
      },
    },
  ],
});
