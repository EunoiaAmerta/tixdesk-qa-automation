// TC-FE-007 & TC-FE-008 — paginasi server-side dan reset ke halaman 1 saat pencarian.
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession } = require('../fixtures/mock-api');

const PAGE_SIZE_DEFAULT = 5;
const TOTAL_ITEMS = 12;
const TOTAL_PAGES = Math.ceil(TOTAL_ITEMS / PAGE_SIZE_DEFAULT);

function ticket(id) {
  return {
    id,
    title: `Tiket uji ${id}`,
    category: 'Hardware',
    priority: 'Medium',
    status: 'Open',
    createdAt: new Date().toISOString(),
    slaDueAt: new Date(Date.now() + 86_400_000).toISOString(),
    requesterName: 'Klien Uji',
    divisionName: 'IT Support',
  };
}

/** Mencatat setiap query page yang diminta, agar reset paginasi bisa dibuktikan. */
async function mockTicketList(page, { requestedPages }) {
  await mockApi(page, {
    '/divisions': { status: 200, body: { data: [{ id: 'div-1', name: 'IT Support' }] } },
    '/users': { status: 200, body: { data: [] } },
  });

  await page.route('**/api/tickets?**', async (route) => {
    const url = new URL(route.request().url());
    const pageParam = Number(url.searchParams.get('page') || 1);
    const pageSize = Number(url.searchParams.get('pageSize') || PAGE_SIZE_DEFAULT);
    const search = url.searchParams.get('search') || '';

    requestedPages.push({ page: pageParam, search });

    // Pencarian menyempitkan total, supaya perilaku reset tetap realistis.
    const total = search ? 3 : TOTAL_ITEMS;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (pageParam - 1) * pageSize;
    const items = Array.from({ length: Math.min(pageSize, Math.max(total - start, 0)) }, (_, i) =>
      ticket(`t-${start + i + 1}`),
    );

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({
        items,
        page: pageParam,
        pageSize,
        totalItems: total,
        totalPages,
        hasPrevious: pageParam > 1,
        hasNext: pageParam < totalPages,
      }),
    });
  });
}

test.describe('Ticket list — paginasi server-side', () => {
  test.beforeEach(async ({ page }) => {
    await seedAdminSession(page);
  });

  test('TC-FE-007 Previous/Next memuat halaman berikut dan indikator entri ikut berubah', async ({ page }) => {
    const requestedPages = [];
    await mockTicketList(page, { requestedPages });
    await page.goto('/tickets');

    await expect(page.getByText(/Showing\s*1\s*to\s*5\s*of\s*12 entries/)).toBeVisible();

    const prev = page.getByRole('button', { name: 'Previous page' });
    const next = page.getByRole('button', { name: 'Next page' });

    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();

    await next.click();

    await expect(page.getByText(/Showing\s*6\s*to\s*10\s*of\s*12 entries/)).toBeVisible();
    expect(requestedPages.some((r) => r.page === 2), 'halaman 2 harus diminta ke server').toBe(true);

    await prev.click();
    await expect(page.getByText(/Showing\s*1\s*to\s*5\s*of\s*12 entries/)).toBeVisible();
  });

  test('TC-FE-008 mengubah pencarian mengembalikan posisi ke halaman 1', async ({ page }) => {
    const requestedPages = [];
    await mockTicketList(page, { requestedPages });
    await page.goto('/tickets');

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByText(/Showing\s*6\s*to\s*10/)).toBeVisible();

    const search = page.getByPlaceholder(/search|cari/i).first();
    await search.fill('printer');

    await expect
      .poll(() => requestedPages.at(-1)?.search, { timeout: 5_000 })
      .toBe('printer');
    expect(requestedPages.at(-1)?.page, 'setelah pencarian harus kembali ke halaman 1').toBe(1);
  });
});
