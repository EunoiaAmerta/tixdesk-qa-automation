// Kontrak autentikasi (sisi positif) terhadap backend asli.
// Token berasal dari global-setup agar kuota AuthPolicy tidak habis oleh suite sendiri.
const { test, expect } = require('@playwright/test');
const { API, loadTokens } = require('./helpers');

test.describe('Auth API — kontrak positif', () => {
  test('health check mengembalikan 200 Healthy', async ({ request }) => {
    test.setTimeout(90_000); // host remote bisa lambat pada percobaan pertama
  
    const res = await request.get(`${API}/health`, { timeout: 60_000 });
    expect(res.status()).toBe(200);
    expect((await res.text()).toLowerCase()).toContain('healthy');
  });

  test('TC-BE-001 token admin berisi claim role Admin dan belum kedaluwarsa', async () => {
    const tokens = loadTokens();
    expect(tokens.admin, 'token admin harus tersedia dari global-setup').toBeTruthy();

    const payload = JSON.parse(Buffer.from(tokens.admin.split('.')[1], 'base64').toString('utf-8'));
    const rawRole = payload.role ?? payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
    const role = Array.isArray(rawRole) ? rawRole[0] : rawRole;
    expect(String(role).toLowerCase()).toBe('admin');
    expect(payload.exp * 1000).toBeGreaterThan(Date.now());
  });

  test('TC-BE-002 token end-user tidak memiliki role Admin', () => {
    const tokens = loadTokens();
    const payload = JSON.parse(Buffer.from(tokens.endUser.split('.')[1], 'base64').toString('utf-8'));
    const rawRole = payload.role ?? payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
    const role = Array.isArray(rawRole) ? rawRole[0] : rawRole;
    expect(String(role).toLowerCase()).not.toBe('admin');
  });

  test('TC-BE-007 endpoint terproteksi menolak request tanpa Authorization', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`);
    expect([401, 403]).toContain(res.status());
  });

  test('TC-BE-008 token rusak ditolak (401)', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`, {
      headers: { Authorization: 'Bearer not-a-real-token' },
    });
    expect(res.status()).toBe(401);
  });
});
