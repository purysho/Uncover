import { defineConfig, devices } from '@playwright/test'

/**
 * Browser acceptance tests run against the production build served at the
 * simulated GitHub Pages subpath http://127.0.0.1:4300/Uncover/ .
 * Run: npm run build && npm run test:e2e
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4300/Uncover/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
  ],
  webServer: {
    command: 'node scripts/serve-dist.mjs 4300 /Uncover/',
    url: 'http://127.0.0.1:4300/Uncover/',
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
})
