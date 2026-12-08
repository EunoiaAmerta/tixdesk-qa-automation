// TC-BE-004 s/d TC-BE-010, TC-BE-019 — state machine tiket & otorisasi transisi.
//
// Setiap test membuat tiketnya sendiri agar urutan tidak saling mengunci, kecuali
// rangkaian pause/resume yang memang harus berurutan (describe.serial).
const { test, expect } = require('@playwright/test');

const { API, authHeaders, readJson, unwrap } = require('../../lib/api');
const { loadTokens, ensureAgent, ensureEndUser } = require('../../lib/actors');
const {
  createTicketExpectOk,
  reassignTicket,
  ticketState,
  putTicketAction,
} = require('../support/fixtures');

test.describe.serial('State machine & otorisasi transisi', () => {
  let adminToken;
  let endUserToken;
  let agent;
  let otherAgent;

  test.beforeAll(async ({ request }) => {
    const tokens = loadTokens();
    adminToken = tokens.admin;
    endUserToken = tokens.endUser;

    agent = await ensureAgent(request, { label: 'agentIT', divisionName: 'IT' });
    otherAgent = await ensureAgent(request, { label: 'agentNetwork', divisionName: 'Network' });
  });

  /** Tiket yang sudah berada di divisi agent uji. */
  async function ticketForAgent(request, overrides = {}) {
    const ticketId = await createTicketExpectOk(request, endUserToken, overrides);
    const moved = await reassignTicket(
      request, adminToken, ticketId, agent.divisionId, 'Siapkan tiket untuk uji state machine',
    );
    expect([200, 204, 409], `reassign: ${JSON.stringify(moved.body)}`).toContain(moved.res.status());
    return ticketId;
  }

  test('TC-BE-004 agent mengklaim tiket divisinya → 204 lalu status InProgress', async ({ request }) => {
    const ticketId = await ticketForAgent(request);

    const claim = await putTicketAction(request, agent.token, ticketId, 'inprogress');

    // BUG-001 ditutup sebagai "Rejected / Not a Bug": 204 No Content adalah kontrak
    // resmi endpoint ini (tidak ada payload untuk dikembalikan). Test mengunci 204.
    expect(claim.res.status(), JSON.stringify(claim.body)).toBe(204);

    const state = await ticketState(request, agent.token, ticketId);
    expect(String(state.status).replace(/\s+/g, '').toLowerCase()).toBe('inprogress');
    expect(state.assigneeId).toBeTruthy();
  });

  test('TC-BE-005 Admin tidak boleh melompati Open → Resolved (400)', async ({ request }) => {
    const ticketId = await createTicketExpectOk(request, endUserToken);

    const res = await putTicketAction(request, adminToken, ticketId, 'resolve');
    expect(res.res.status(), JSON.stringify(res.body)).toBe(400);

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.status).toLowerCase()).toBe('open');
  });

  test('TC-BE-006 Admin tidak boleh menutup tiket yang belum Resolved (400)', async ({ request }) => {
    const ticketId = await ticketForAgent(request);
    await putTicketAction(request, agent.token, ticketId, 'inprogress');

    const res = await putTicketAction(request, adminToken, ticketId, 'close');
    expect(res.res.status(), JSON.stringify(res.body)).toBe(400);

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.status).replace(/\s+/g, '').toLowerCase()).toBe('inprogress');
  });

  test('TC-BE-007 agent menunda tiket setelah membalas klien → Pending', async ({ request }) => {
    const ticketId = await ticketForAgent(request);
    await putTicketAction(request, agent.token, ticketId, 'inprogress');

    const reply = await request.post(`${API}/tickets/${ticketId}/messages`, {
      headers: authHeaders(agent.token),
      multipart: { Message: 'Kami sedang memeriksa perangkat Anda.', IsInternalNote: 'false' },
    });
    expect(reply.status(), await reply.text()).toBe(201);

    const pause = await putTicketAction(request, agent.token, ticketId, 'pending');
    expect([200, 204], JSON.stringify(pause.body)).toContain(pause.res.status());

    const state = await ticketState(request, agent.token, ticketId);
    expect(String(state.status).toLowerCase()).toBe('pending');
  });

  test('TC-BE-008 agent dilarang menunda bila pesan publik terakhir milik klien (409)', async ({ request }) => {
    const ticketId = await ticketForAgent(request);
    await putTicketAction(request, agent.token, ticketId, 'inprogress');

    // Klien membalas lebih dulu → agent bukan pengirim pesan publik terakhir.
    const clientMessage = await request.post(`${API}/tickets/${ticketId}/messages`, {
      headers: authHeaders(endUserToken),
      multipart: { Message: 'Sudah saya coba restart, masih error.', IsInternalNote: 'false' },
    });
    expect(clientMessage.status(), await clientMessage.text()).toBe(201);

    const pause = await putTicketAction(request, agent.token, ticketId, 'pending');
    expect(pause.res.status(), JSON.stringify(pause.body)).toBe(409);
  });

  test('TC-BE-009 Admin melanjutkan tiket Pending → InProgress', async ({ request }) => {
    const ticketId = await ticketForAgent(request);
    await putTicketAction(request, agent.token, ticketId, 'inprogress');

    await request.post(`${API}/tickets/${ticketId}/messages`, {
      headers: authHeaders(agent.token),
      multipart: { Message: 'Menunggu konfirmasi Anda.', IsInternalNote: 'false' },
    });
    const pause = await putTicketAction(request, agent.token, ticketId, 'pending');
    expect([200, 204], JSON.stringify(pause.body)).toContain(pause.res.status());

    const resume = await putTicketAction(request, adminToken, ticketId, 'resume');
    expect([200, 204], JSON.stringify(resume.body)).toContain(resume.res.status());

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.status).replace(/\s+/g, '').toLowerCase()).toBe('inprogress');
  });

  test('TC-BE-010 klien lain tidak boleh reopen tiket orang (403)', async ({ request }) => {
    const ticketId = await ticketForAgent(request);
    await putTicketAction(request, agent.token, ticketId, 'inprogress');
    const resolve = await putTicketAction(request, agent.token, ticketId, 'resolve');
    expect([200, 204], JSON.stringify(resolve.body)).toContain(resolve.res.status());

    const otherEndUser = await ensureEndUser(request);

    const reopen = await request.post(`${API}/tickets/${ticketId}/reopen`, {
      headers: authHeaders(otherEndUser.token),
      data: { message: 'Saya ingin membuka tiket orang lain.' },
    });

    // BUG-002 menuntut 403 (bukan 400). Kode saat ini melempar ForbiddenException.
    expect(reopen.status(), await reopen.text()).toBe(403);
  });

  test('TC-BE-019 agent divisi lain tidak boleh mengklaim tiket (403)', async ({ request }) => {
    const ticketId = await createTicketExpectOk(request, endUserToken, { Category: 'Hardware' });

    const claim = await putTicketAction(request, otherAgent.token, ticketId, 'inprogress');
    expect(claim.res.status(), JSON.stringify(claim.body)).toBe(403);

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.status).toLowerCase()).toBe('open');
  });

  test('tiket tak dikenal → 404 pada endpoint aksi', async ({ request }) => {
    const res = await putTicketAction(request, adminToken, '00000000-0000-0000-0000-000000000000', 'resolve');
    expect(res.res.status(), JSON.stringify(res.body)).toBe(404);
    const body = await readJson(res.res);
    expect(unwrap(body)).toBeTruthy();
  });
});
