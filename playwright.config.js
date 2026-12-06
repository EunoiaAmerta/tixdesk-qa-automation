// @ts-check
const { defineConfig } = require('@playwright/test');

/**
 * API E2E suite untuk TixDesk — berjalan terhadap backend ASP.NET Core
 * yang terhubung ke database PostgreSQL (Neon) lewat appsettings kredensial
 * lokal. Tidak ada mocking di sini: setiap request benar-benar menyentuh
 * database.
 *
 * Jalankan:  ./run-tests.sh            (semua)
 *            ./run-tests.sh auth       (satu file)
 *            RUN_RATE_LIMIT=1 ./run-tests.sh   (ikutkan uji rate limit)
 */
module.exports = defineConfig({
  testDir: './tests',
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
