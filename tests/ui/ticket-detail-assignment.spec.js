// TC-FE-014 (BUG-006) & TC-FE-015 (BUG-007) — penugasan agen dan validasi alasan reassign.
//
// Keduanya ditulis sebagai test.fail: bug masih terbuka, jadi ekspektasi yang benar
// TIDAK terpenuhi. Ketika perbaikan dirilis, Playwright akan menandai test ini gagal
// ("expected to fail, but passed") sebagai isyarat untuk dihapus tanda fixme-nya.
//
// Bukti kode (per pembacaan TicketDetail.jsx):
//   - BUG-006: setAgents(allUsers.filter(isStaffRole)) — tanpa filter ticket.divisionId
//   - BUG-007: textarea `required` tanpa minLength, tombol hanya butuh nilai truthy
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession } = require('../fixtures/mock-api');

const TICKET_ID = '11111111-2222-3333-4444-555555555555';

const DIVISIONS = [
  { id: 'div-it', name: 'IT Support' },
  { id: 'div-net', name: 'Network Support' },
];

const USERS = [
  { id: 'u-agent-it', fullName: 'Agent IT', email: 'agent.it@example.com', role: 'Agent', divisionId: 'div-it' },
  { id: 'u-agent-net', fullName: 'Agent Network', email: 'agent.net@example.com', role: 'Agent', divisionId: 'div-net' },
  { id: 'u-admin', fullName: 'Admin Satu', email: 'admin@example.com', role: 'Admin', divisionId: null },
];

const TICKET = {
  id: TICKET_ID,
  title: 'Printer lantai 2 macet',
  description: 'Tidak bisa mencetak dokumen.',
  category: 'Hardware',
  priority: 'Medium',
  status: 'Open',
  createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  slaDueAt: new Date(Date.now() + 7_200_000).toISOString(),
  requesterName: 'Klien Uji',
  divisionId: 'div-it',
  divisionName: 'IT Support',
  assigneeId: null,
  assigneeName: null,
};

async function openTicketDetail(page) {
  await mockApi(page, {
    '/divisions': { status: 200, body: { data: DIVISIONS } },
    '/users': { status: 200, body: { data: USERS } },
    [`/tickets/${TICKET_ID}`]: { status: 200, body: TICKET },
  });
  await seedAdminSession(page);
  await page.goto(`/admin/tickets/${TICKET_ID}`);
  await expect(page.getByText('Printer lantai 2 macet')).toBeVisible();
}

test.describe('Ticket detail — penugasan', () => {
  test('halaman detail merender divisi dan tombol penugasan', async ({ page }) => {
    await openTicketDetail(page);

    await expect(page.getByText('IT Support').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Assign Agent' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reassign Division' })).toBeVisible();
  });

  test.fail(
    'TC-FE-014 [BUG-006] dropdown Assign Agent hanya boleh memuat staf divisi tiket',
    async ({ page }) => {
      await openTicketDetail(page);

      await page.getByRole('button', { name: 'Assign Agent' }).click();
      const modal = page.locator('form').filter({ hasText: /Assign Agent/i });

      // Harapan: hanya Agent IT. Kenyataan: Agent Network dan Admin ikut muncul.
      await expect(modal.getByText('Agent Network')).toHaveCount(0);
      await expect(modal.getByText('Admin Satu')).toHaveCount(0);
      await expect(modal.getByText('Agent IT')).toBeVisible();
    },
  );

  test.fail(
    'TC-FE-015 [BUG-007] alasan reassign kurang dari 5 karakter harus ditolak',
    async ({ page }) => {
      await openTicketDetail(page);

      await page.getByRole('button', { name: 'Reassign Division' }).click();
      await page.locator('select').last().selectOption('div-net');
      await page.locator('textarea').fill('x');

      const save = page.getByRole('button', { name: /Save Changes/i });
      await expect(save, 'tombol simpan harus disabled untuk alasan 1 karakter').toBeDisabled();
    },
  );
});
