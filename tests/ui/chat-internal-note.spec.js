// TC-FE-018 — pembedaan visual pesan catatan internal pada linimasa chat.
//
// API dimock, jadi yang diuji adalah keputusan render: pesan dengan
// isInternalNote=true harus memakai gelembung dan label yang berbeda, dan pesan
// publik tidak boleh ikut tertandai.
const { test, expect } = require('@playwright/test');
const { mockApi, seedAdminSession } = require('../fixtures/mock-api');

const TICKET_ID = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

const TICKET = {
  id: TICKET_ID,
  title: 'Switch lantai 3 down',
  status: 'In Progress',
  category: 'Network',
  priority: 'High',
  requesterName: 'Klien Uji',
  divisionName: 'IT Support',
  createdAt: new Date().toISOString(),
};

const MESSAGES = [
  {
    id: 'm-public',
    ticketId: TICKET_ID,
    senderId: 'u-client',
    senderName: 'Klien Uji',
    message: 'Switch mati total sejak pagi.',
    isInternalNote: false,
    createdAt: new Date(Date.now() - 7_200_000).toISOString(),
  },
  {
    id: 'm-internal',
    ticketId: TICKET_ID,
    senderId: 'u-agent',
    senderName: 'Agent IT',
    message: 'Port 24 kena loop, siapkan kabel cadangan.',
    isInternalNote: true,
    createdAt: new Date(Date.now() - 5_400_000).toISOString(),
  },
  {
    id: 'm-agent',
    ticketId: TICKET_ID,
    senderId: 'u-agent',
    senderName: 'Agent IT',
    message: 'Kami sedang menangani, mohon tunggu.',
    isInternalNote: false,
    createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  },
];

async function openChat(page) {
  await mockApi(page, {
    '/tickets': { status: 200, body: { items: [TICKET], page: 1, pageSize: 50, totalItems: 1, totalPages: 1 } },
    [`/tickets/${TICKET_ID}`]: { status: 200, body: TICKET },
    [`/tickets/${TICKET_ID}/messages`]: { status: 200, body: { data: MESSAGES } },
  });
  await seedAdminSession(page);
  await page.goto(`/chats?ticket=${TICKET_ID}`);
}

test.describe('Chat — catatan internal', () => {
  test('TC-FE-018 catatan internal tampil beda dari pesan publik', async ({ page }) => {
    await openChat(page);

    const internalBubble = page.locator('.chat-bubble-internal').first();
    await expect(internalBubble).toBeVisible();

    // Label khusus hanya boleh muncul pada pesan internal.
    const noteBadges = page.locator('[aria-label="Internal note"]');
    await expect(noteBadges).toHaveCount(1);
    await expect(page.getByText('INTERNAL NOTE', { exact: true })).toBeVisible();

    // Dua pesan publik harus tetap ada dan gelembungnya bukan tipe internal.
    const publicBubbles = page.locator('.chat-bubble:not(.chat-bubble-internal)');
    await expect(publicBubbles).toHaveCount(2);
    // Dicari di dalam gelembung chat: teks yang sama juga muncul sebagai preview sidebar.
    await expect(page.locator('.chat-bubble').filter({ hasText: 'Switch mati total sejak pagi.' })).toHaveCount(1);
    await expect(page.locator('.chat-bubble').filter({ hasText: 'Kami sedang menangani, mohon tunggu.' })).toHaveCount(1);
    await expect(publicBubbles.locator('[aria-label="Internal note"]')).toHaveCount(0);
  });

  test('TC-FE-018 warna gelembung internal berbeda dari gelembung publik', async ({ page }) => {
    await openChat(page);

    const background = async (selector) => {
      const el = page.locator(selector).first();
      await expect(el).toBeVisible();
      return el.evaluate((node) => {
        const style = getComputedStyle(node);
        return `${style.backgroundColor}|${style.borderColor}|${style.color}`;
      });
    };

    const internal = await background('.chat-bubble-internal');
    const publicMessage = await background('.chat-bubble-user, .chat-bubble-agent');

    expect(internal, 'gelembung internal harus punya warna berbeda').not.toBe(publicMessage);
  });
});
