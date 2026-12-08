// TC-FE-005 — regresi BUG-005:
// "Gagal memuat ringkasan tiket tidak menampilkan pesan error & tombol Retry".
//
// Status BUG-005 saat suite ini disusun: masih terbuka (Minor / P3).
// Kode src/pages/admin/Analytics.jsx menelan error status-counts (catch kosong)
// sehingga kartu KPI menampilkan 0 tanpa pesan apa pun. Test pertama mengunci
// perilaku saat ini agar regresi lain terdeteksi; test kedua adalah syarat tutup
// bug dan sengaja ditandai fixme sampai perbaikan dirilis.
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession } = require('../fixtures/mock-api');

test.describe('Analytics — ringkasan tiket (BUG-005)', () => {
  test('halaman tetap render saat status-counts gagal (tidak crash)', async ({ page }) => {
    await mockApi(page, {
      '/tickets/status-counts': { status: 500, body: { message: 'Internal Server Error' } },
    });
    await seedAdminSession(page);

    await page.goto('/admin/analytics');

    await expect(page.getByRole('heading', { name: /Analytics/i }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ticket Queue Status' })).toBeVisible();
    await expect(page.getByText('OPEN', { exact: true })).toBeVisible();
  });

  test.fixme(
    'BUG-005 [harapan] status-counts gagal harus menampilkan pesan error + tombol Retry',
    async ({ page }) => {
      // Hapus .fixme setelah perbaikan dirilis — test ini syarat tutupnya BUG-005.
      await mockApi(page, {
        '/tickets/status-counts': { status: 500, body: { message: 'Internal Server Error' } },
      });
      await seedAdminSession(page);
      await page.goto('/admin/analytics');

      await expect(page.getByText(/Gagal memuat ringkasan tiket/i)).toBeVisible();
      await expect(page.getByRole('button', { name: /retry|coba lagi/i })).toBeVisible();
    },
  );
});
