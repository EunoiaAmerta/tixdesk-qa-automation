// Route guard Web Admin: halaman /admin/* hanya untuk sesi Admin yang valid.
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession, fakeJwt } = require('../fixtures/mock-api');

test.describe('Route guard Admin', () => {
  test('tanpa sesi, akses /admin/dashboard dialihkan ke /login', async ({ page }) => {
    await mockApi(page);
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('token ber-role Agent tidak boleh membuka halaman admin', async ({ page }) => {
    await mockApi(page);
    await seedAdminSession(page, { role: 'Agent', sub: 'agent-1' });
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/login/);
  });

  test('sesi Admin valid membuka Analytics tanpa redirect', async ({ page }) => {
    await mockApi(page);
    await seedAdminSession(page, { role: 'Admin', sub: 'admin-1' });
    await page.goto('/admin/analytics');
    await expect(page).toHaveURL(/\/admin\/analytics/);
    await expect(page.getByRole('heading', { name: /Analytics/i }).first()).toBeVisible();
  });

  test('token kedaluwarsa masih diterima klien (temuan: exp tidak divalidasi)', async ({ page }) => {
    await mockApi(page);

    // Token kedaluwarsa disusun di Node, bukan di browser (Buffer tidak ada di page context).
    const b64 = (obj) =>
      Buffer.from(JSON.stringify(obj)).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const expired = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({
      role: 'Admin',
      sub: 'admin-1',
      exp: Math.floor(Date.now() / 1000) - 60,
    })}.signature-not-verified`;

    await page.addInitScript((t) => window.localStorage.setItem('token', t), expired);
    await page.goto('/admin/dashboard');

    // TEMUAN (belum ada ID di tracker): ProtectedRoute memakai jwt-decode tanpa
    // memeriksa `exp`, sehingga token kedaluwarsa tetap membuka halaman admin.
    // Penjagaan sebenarnya berada di server (401 pada request API), tetapi sesi
    // klien tidak berakhir sendiri. Test ini mengunci perilaku saat ini; ubah
    // menjadi expect(/\/login/) setelah validasi exp ditambahkan.
    await expect(page).toHaveURL(/\/admin\/dashboard/);
  });

  test('fakeJwt menghasilkan tiga segmen token', () => {
    expect(fakeJwt().split('.')).toHaveLength(3);
  });
});
