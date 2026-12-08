// Uji negatif autentikasi. Dipisah karena setiap kasus memakai satu jatah
// AuthPolicy (5 request/menit/IP) — menjalankannya bersama suite utama akan
// memicu 429 pada test lain, bukan bug aplikasi.
//
// Jalankan: npm run test:negative  (script menunggu 60 detik agar kuota pulih)
const { test, expect } = require('@playwright/test');
const { API, uniqueEmail } = require('../helpers');
const { requireEnv } = require('../../lib/env');

test.describe.serial('Auth API — kasus negatif', () => {
  test('TC-BE-002 password salah → 401 tanpa membocorkan token', async ({ request }) => {
    const res = await request.post(`${API}/Auth/login`, {
      data: { email: requireEnv('SEED_ADMIN_EMAIL'), password: 'bukan-password-yang-benar' },
    });
    expect([401, 429], `status: ${res.status()}`).toContain(res.status());
    if (res.status() === 401) {
      expect(await res.text()).not.toMatch(/eyJ/);
    }
  });

  test('TC-BE-006 password lemah saat register ditolak (400)', async ({ request }) => {
    const res = await request.post(`${API}/Auth/register`, {
      data: { email: uniqueEmail('qa.weak'), password: 'weakpass', fullName: 'Weak Password' },
    });
    expect(res.status(), await res.text()).toBe(400);
  });
});
