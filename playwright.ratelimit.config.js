// Konfigurasi khusus uji rate limit: tidak memakai globalSetup (yang melakukan 2 login)
// karena tujuannya justru menghabiskan kuota AuthPolicy.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/api',
  testMatch: '**/rate-limit.spec.js',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.API_BASE_URL || 'http://localhost:5213/api',
    extraHTTPHeaders: { Accept: 'application/json' },
  },
});
