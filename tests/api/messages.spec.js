// TC-BE-011 s/d TC-BE-015 — kontrak pesan tiket & isolasi catatan internal.
const { test, expect } = require('@playwright/test');

const { API, authHeaders, readJson, unwrap } = require('../../lib/api');
const { loadTokens, ensureAgent } = require('../../lib/actors');
const {
  createTicketExpectOk,
  reassignTicket,
  ticketState,
  putTicketAction,
  sendMessage,
} = require('../support/fixtures');

test.describe.serial('Pesan tiket & catatan internal', () => {
  let adminToken;
  let endUserToken;
  let agent;

  test.beforeAll(async ({ request }) => {
    const tokens = loadTokens();
    adminToken = tokens.admin;
    endUserToken = tokens.endUser;
    agent = await ensureAgent(request, { label: 'agentIT', divisionName: 'IT' });
  });

  async function claimedTicket(request) {
    const ticketId = await createTicketExpectOk(request, endUserToken);
    const moved = await reassignTicket(
      request, adminToken, ticketId, agent.divisionId, 'Siapkan tiket uji pesan',
    );
    expect([200, 204, 409], JSON.stringify(moved.body)).toContain(moved.res.status());
    await putTicketAction(request, agent.token, ticketId, 'inprogress');
    return ticketId;
  }

  test('TC-BE-011 agent mengirim catatan internal → 201 dengan isInternalNote true', async ({ request }) => {
    const ticketId = await claimedTicket(request);

    const { res, body } = await sendMessage(request, agent.token, ticketId, {
      message: 'Analisa internal kendala port switch.',
      isInternalNote: true,
    });

    expect(res.status(), JSON.stringify(body)).toBe(201);
    expect(unwrap(body).isInternalNote).toBe(true);

    // Klien tidak boleh melihat catatan internal ini.
    const clientView = await request.get(`${API}/tickets/${ticketId}/messages`, {
      headers: authHeaders(endUserToken),
    });
    expect(clientView.status()).toBe(200);
    expect(JSON.stringify(await clientView.json())).not.toContain('Analisa internal kendala port switch');
  });

  test('TC-BE-012 End User memaksa IsInternalNote=true → server menyimpan false', async ({ request }) => {
    const ticketId = await claimedTicket(request);

    const { res, body } = await sendMessage(request, endUserToken, ticketId, {
      message: 'Halo, saya coba menyelipkan flag internal.',
      isInternalNote: true,
    });

    expect(res.status(), JSON.stringify(body)).toBe(201);
    expect(unwrap(body).isInternalNote).toBe(false);
  });

  test('TC-BE-013 pesan pada tiket Resolved ditolak sebelum tersimpan (400)', async ({ request }) => {
    const ticketId = await claimedTicket(request);
    await putTicketAction(request, agent.token, ticketId, 'resolve');

    const { res, body } = await sendMessage(request, endUserToken, ticketId, {
      message: 'Pesan setelah resolved harus ditolak.',
    });

    expect(res.status(), JSON.stringify(body)).toBe(400);
    const message = JSON.stringify(body).toLowerCase();
    expect(message).toContain('sudah diselesaikan');
    expect(message).toContain('reopen');
  });

  test('TC-BE-014 pesan pada tiket Closed ditolak permanen (400)', async ({ request }) => {
    const ticketId = await claimedTicket(request);
    await putTicketAction(request, agent.token, ticketId, 'resolve');
    const close = await putTicketAction(request, adminToken, ticketId, 'close');
    expect([200, 204], JSON.stringify(close.body)).toContain(close.res.status());

    const { res, body } = await sendMessage(request, endUserToken, ticketId, {
      message: 'Pesan pada tiket yang sudah ditutup.',
    });

    expect(res.status(), JSON.stringify(body)).toBe(400);
    expect(JSON.stringify(body).toLowerCase()).toContain('ditutup');
  });

  test('TC-BE-015 balasan Admin pada tiket unassigned → catatan internal, tanpa auto-assign', async ({ request }) => {
    // Perilaku yang dikunci: keputusan Zero-Trust SB4-24 — balasan Admin pada tiket
    // tanpa penanggung jawab WAJIB menjadi catatan internal agar Admin tidak
    // ter-assign otomatis. BUG-003 & BUG-013 ditutup sebagai "Rejected / Not a Bug"
    // dengan alasan yang sama.
    const ticketId = await createTicketExpectOk(request, endUserToken);

    const before = await ticketState(request, adminToken, ticketId);
    expect(before.assigneeId).toBeNull();

    const { res, body } = await sendMessage(request, adminToken, ticketId, {
      message: 'Kami sedang meninjau laporan Anda.',
      isInternalNote: false,
    });

    expect(res.status(), JSON.stringify(body)).toBe(201);
    expect(unwrap(body).isInternalNote, 'balasan admin pada tiket unassigned harus internal').toBe(true);

    const after = await ticketState(request, adminToken, ticketId);
    expect(after.assigneeId, 'admin tidak boleh ter-assign otomatis').toBeNull();
    expect(String(after.status).toLowerCase(), 'status tetap di antrean divisi').toBe('open');
    expect(after.firstResponseAt, 'SLA first response belum terisi oleh Admin').toBeNull();
  });

  test('pesan kosong tanpa lampiran ditolak (400)', async ({ request }) => {
    const ticketId = await claimedTicket(request);

    const { res, body } = await sendMessage(request, agent.token, ticketId, { message: '   ' });
    expect(res.status(), JSON.stringify(body)).toBe(400);
  });
});
