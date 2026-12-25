import { defineConfig } from '@playwright/test';

/**
 * Browser tests against the dev server and the Firebase emulators. Run them with `npm run test:e2e`, which
 * starts the emulators first. They use the installed Google Chrome, so there is no browser to download.
 */
const URL = 'http://127.0.0.1:5199';   // same host as the auth emulator: its pop-up and iframe must share storage

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,                 // every test signs in with its own accounts
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: URL,
    actionTimeout: 10_000,
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 5199 --strictPort',
    url: URL,
    // Placeholders: nothing here reaches a real project (these win over .env.local).
    env: {
      VITE_FIREBASE_EMULATOR: 'true',
      VITE_FIREBASE_API_KEY: 'demo-key',
      VITE_FIREBASE_AUTH_DOMAIN: '127.0.0.1',
      VITE_FIREBASE_PROJECT_ID: 'demo-cinevisto',
      VITE_FIREBASE_APP_ID: '1:1:web:1',
      VITE_FIREBASE_MEASUREMENT_ID: '',
      VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: '',
    },
  },
});
