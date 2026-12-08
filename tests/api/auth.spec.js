// TC-BE-001 / TC-BE-002 — kontrak autentikasi.
//
// Catatan kuota: AuthPolicy membatasi 5 request login per menit per IP.
// File ini hanya memakai dua request login tambahan; sisanya membaca token hasil
// global-setup sehingga suite tidak memblokir dirinya sendiri.
const { test, expect } = require('@playwright/test');
const { API, readJson, roleOf, decodeJwt } = require('../../lib/api');
const { requireEnv } = require('../../lib/env');
const { loadTokens } = require('../../lib/actors');

// Sengaja bukan kredensial: nilai apa pun yang salah harus menghasilkan 401.
const WRONG_PASSWORD = 'bukan-password-yang-benar';

test.describe('Auth API — kontrak', () => {
  test('TC-BE-001 login kredensial valid → 200 + token ber-claim Admin', async ({ request }) => {
    const email = requireEnv('SEED_ADMIN_EMAIL');
    const password = requireEnv('SEED_ADMIN_PASSWORD');

    const res = await request.post(`${API}/Auth/login`, { data: { email, password } });
    expect(res.status(), await res.text()).toBe(200);

    const body = await readJson(res);
    const token = body.token || body.accessToken;
    expect(token, 'login sukses wajib mengembalikan token').toBeTruthy();
    expect(roleOf(token)).toBe('admin');

    const payload = decodeJwt(token);
    expect(payload.exp * 1000).toBeGreaterThan(Date.now());
    // Respons tidak boleh mengirim hash password dalam bentuk apa pun.
    expect(JSON.stringify(body).toLowerCase()).not.toContain('passwordhash');
  });

  test('TC-BE-002 login password salah → 401 tanpa membocorkan token', async ({ request }) => {
    const res = await request.post(`${API}/Auth/login`, {
      data: { email: requireEnv('SEED_ADMIN_EMAIL'), password: WRONG_PASSWORD },
    });

    expect(res.status(), await res.text()).toBe(401);
    const body = await res.text();
    expect(body).not.toMatch(/eyJ/);
    expect(body.toLowerCase()).not.toContain('passwordhash');
  });

  test('token global-setup berisi peran yang benar per akun', () => {
    const tokens = loadTokens();
    expect(tokens.admin, 'token admin harus tersedia dari global-setup').toBeTruthy();
    expect(tokens.endUser, 'token end-user harus tersedia dari global-setup').toBeTruthy();

    expect(roleOf(tokens.admin)).toBe('admin');
    expect(roleOf(tokens.endUser)).toBe('end user');
  });

  test('endpoint terproteksi menolak request tanpa Authorization (401/403)', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`);
    expect([401, 403]).toContain(res.status());
  });

  test('token rusak ditolak (401)', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`, {
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    expect(res.status()).toBe(401);
  });
});
