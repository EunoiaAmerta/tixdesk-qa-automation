// @ts-check
const { defineConfig } = require('@playwright/test');

/**
 * Suite API TixDesk — berjalan terhadap backend ASP.NET Core + PostgreSQL nyata.
 * Tidak ada mocking: setiap request menyentuh database.
 *
 * Setup awal  : salin .env.example → .env, isi API_BASE_URL + akun seeder.
 * Jalankan    : npx playwright test            (suite inti)
 *               RUN_RATE_LIMIT=1 npx playwright test --config=playwright.ratelimit.config.js
 *               npx playwright test --config=playwright.negative.config.js
 * Laporan     : npx playwright show-report
 */
module.exports = defineConfig({
  testDir: './tests/api',
  // Dua file ini sengaja opt-in: keduanya menghabiskan kuota AuthPolicy
  // (5 login/menit/IP) sehingga akan memblokir test lain bila ikut serta.
  testIgnore: ['**/auth-negative.spec.js', '**/rate-limit.spec.js'],
  globalSetup: require.resolve('./global-setup'),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: process.env.API_BASE_URL || 'http://localhost:5213/api',
    extraHTTPHeaders: { Accept: 'application/json' },
    trace: 'retain-on-failure',
  },
});
