import { defineConfig, devices } from '@playwright/test';

// Production web review: the static export served by `serve.js` on port 3000.
// Override with PRODUCTION_BASE_URL only for another production-equivalent host.
const baseURL = process.env.PRODUCTION_BASE_URL ?? 'http://127.0.0.1:3000/';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: '../../../../generated-artifacts/production-web/test-results',
  reporter: [['list'], ['json', { outputFile: '../../../../generated-artifacts/production-web/results.json' }]],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    {
      name: 'chromium-desktop-1440',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'chromium-mobile-390',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 390, height: 844 } },
    },
    {
      name: 'firefox-desktop-1440',
      use: { browserName: 'firefox', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'webkit-desktop-1440',
      use: { browserName: 'webkit', viewport: { width: 1440, height: 900 } },
    },
  ],
});
