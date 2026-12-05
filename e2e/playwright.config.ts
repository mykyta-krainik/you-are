import { defineConfig, devices } from '@playwright/test';

// Ports and database are separate from the dev setup (web 3000, api 4000, mock wiki 4200, db you_are).
const WIKI_PORT = 4301;
const API_PORT = 4300;
const WEB_PORT = 3300;
const DATABASE_URL = 'postgres://you_are:you_are@localhost:5433/you_are_e2e';
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  forbidOnly: true,
  reporter: [['list']],
  use: {
    baseURL: WEB_ORIGIN,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'mock-wikipedia',
      command: 'node ../scripts/mock-wikipedia.mjs',
      env: { PORT: String(WIKI_PORT) },
      port: WIKI_PORT,
      reuseExistingServer: false,
    },
    {
      name: 'api',
      command: `node scripts/reset-db.mjs ${DATABASE_URL} && pnpm --filter @you-are/api exec tsx src/main.ts`,
      env: {
        PORT: String(API_PORT),
        DATABASE_URL,
        APP_ORIGIN: WEB_ORIGIN,
        WIKI_USER_AGENT: 'you-are-e2e/0.1 (local test run)',
        WIKI_BASE_URL_OVERRIDE: `http://localhost:${WIKI_PORT}`,
        LLM_PROVIDER: 'mock',
        LLM_DAILY_CAP: '1000',
        MOCK_LLM_DELAY_MS: '40',
        LOG_LEVEL: 'warn',
        // Each test sends its own client address (tests/support.ts), so the per-IP limit of five
        // logins and registrations a minute applies per test, as it would per player.
        CLIENT_IP_HEADER: 'x-e2e-client',
      },
      port: API_PORT,
      timeout: 60_000,
      reuseExistingServer: false,
    },
    {
      name: 'web',
      command: `pnpm --filter @you-are/web exec next dev -p ${WEB_PORT}`,
      env: { API_URL: `http://localhost:${API_PORT}`, NEXT_TELEMETRY_DISABLED: '1' },
      url: `${WEB_ORIGIN}/login`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
