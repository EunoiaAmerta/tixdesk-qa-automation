// @ts-check
const { defineConfig } = require('@playwright/test');

/**
 * Suite UI Web Admin — berjalan TANPA backend.
 *
 * Seluruh endpoint /api dimock (tests/fixtures/mock-api.js), sehingga suite ini
 * mengunci perilaku antarmuka secara deterministik dan bisa jalan di CI mana pun.
 * Yang dibutuhkan hanya dev server frontend:
 *
 *   cd tixdesk-frontend && npm run dev        # http://localhost:5173
 *   WEB_BASE_URL=http://localhost:5173 npx playwright test --config=playwright.ui.config.js
 */
module.exports = defineConfig({
  testDir: './tests/ui',
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/ui', open: 'never' }]],
  use: {
    baseURL: process.env.WEB_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer: process.env.WEB_BASE_URL
    ? undefined
    : {
        command: process.env.WEB_DEV_COMMAND || 'npm run dev',
        cwd: process.env.WEB_PROJECT_DIR || '../tixdesk-frontend',
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
