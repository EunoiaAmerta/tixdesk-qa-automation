// TC-FE-004, TC-FE-006, TC-FE-021 — Analytics: kartu antrean, responsivitas grid,
// dan ekspor ZIP. API dimock, jadi test hanya mengunci perilaku antarmuka.
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession } = require('../fixtures/mock-api');

const COUNTS = { open: 4, pending: 2, inProgress: 3, resolved: 7, closed: 5, overdue: 1 };

test.describe('Analytics — kartu antrean & ekspor', () => {
  test.beforeEach(async ({ page }) => {
    await mockApi(page, {
      '/tickets/status-counts': { status: 200, body: { data: COUNTS } },
    });
    await seedAdminSession(page);
  });

  test('TC-FE-004 enam kartu status antrean tampil dengan angka dari API', async ({ page }) => {
    await page.goto('/admin/analytics');

    for (const label of ['OPEN', 'IN PROGRESS', 'RESOLVED', 'CLOSED', 'OVERDUE', 'PENDING']) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }

    // Angka dari /tickets/status-counts benar-benar dipakai, bukan placeholder 0.
    await expect(page.getByText(String(COUNTS.open), { exact: true }).first()).toBeVisible();
    await expect(page.getByText(String(COUNTS.overdue), { exact: true }).first()).toBeVisible();
  });

  test('TC-FE-006 grid kartu berubah kolom sesuai lebar layar', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/analytics');

    const grid = page.locator('div.grid').filter({ hasText: 'OPEN' }).first();
    await expect(grid).toBeVisible();

    const columnsAt = async (width) => {
      await page.setViewportSize({ width, height: 900 });
      return grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    };

    const mobile = await columnsAt(390);
    const desktop = await columnsAt(1440);

    expect(mobile, 'mobile memakai grid 2 kolom').toBe(2);
    expect(desktop, 'desktop memakai grid 6 kolom').toBe(6);
  });

  test('TC-FE-021 tombol Export menghasilkan berkas ZIP', async ({ page }) => {
    await page.goto('/admin/analytics');

    const downloadPromise = page.waitForEvent('download', { timeout: 15_000 });
    await page.getByRole('button', { name: /Export Analytics/i }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^tixdesk-ticket-analytics-.*\.zip$/);
  });
});
