// Konfigurasi khusus uji negatif auth: tanpa globalSetup, karena tujuannya
// memakai jatah AuthPolicy (5 request/menit/IP) secara sengaja.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/api',
  testMatch: '**/auth-negative.spec.js',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.API_BASE_URL || 'http://localhost:5213/api',
    extraHTTPHeaders: { Accept: 'application/json' },
  },
});
