// Fixtures domain: fungsi kecil yang menyusun request API TixDesk.
// Semua memakai token dari lib/actors.js sehingga tiap spec tidak perlu tahu
// cara login maupun cara membuat akun pendukung.
const { API, authHeaders, readJson, unwrap } = require('../../lib/api');

const uniqueSuffix = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function createTicket(request, token, overrides = {}) {
  const payload = {
    Title: `QA ticket ${uniqueSuffix()}`,
    Description: 'Tiket dibuat otomatis oleh suite Playwright.',
    Category: 'Hardware',
    Priority: 'Medium',
    ...overrides,
  };

  const res = await request.post(`${API}/tickets`, {
    headers: authHeaders(token),
    multipart: payload,
  });

  return { res, body: await readJson(res) };
}

async function createTicketExpectOk(request, token, overrides = {}) {
  const { res, body } = await createTicket(request, token, overrides);
  if (res.status() !== 201) {
    throw new Error(`Gagal membuat tiket fixture (HTTP ${res.status()}): ${JSON.stringify(body)}`);
  }
  return body.id;
}

async function getTicket(request, token, ticketId) {
  const res = await request.get(`${API}/tickets/${ticketId}`, { headers: authHeaders(token) });
  return { res, body: await readJson(res) };
}

async function ticketState(request, token, ticketId) {
  const { body } = await getTicket(request, token, ticketId);
  const ticket = unwrap(body) || {};
  return {
    status: ticket.status ?? ticket.Status,
    assigneeId: ticket.assigneeId ?? ticket.AssigneeId ?? null,
    divisionId: ticket.divisionId ?? ticket.DivisionId ?? null,
    divisionName: ticket.divisionName ?? ticket.DivisionName ?? null,
    responseSlaDueAt: ticket.responseSlaDueAt ?? ticket.ResponseSlaDueAt ?? null,
    resolutionSlaDueAt: ticket.resolutionSlaDueAt ?? ticket.ResolutionSlaDueAt ?? null,
    firstResponseAt: ticket.firstResponseAt ?? ticket.FirstResponseAt ?? null,
    histories: ticket.histories ?? ticket.Histories ?? [],
  };
}

async function putTicketAction(request, token, ticketId, action, data) {
  const res = await request.put(`${API}/tickets/${ticketId}/${action}`, {
    headers: authHeaders(token, data ? { 'Content-Type': 'application/json' } : {}),
    ...(data ? { data } : {}),
  });
  return { res, body: await readJson(res) };
}

async function reassignTicket(request, token, ticketId, targetDivisionId, reason) {
  return putTicketAction(request, token, ticketId, 'reassign', { targetDivisionId, reason });
}

async function assignTicket(request, token, ticketId, assigneeId) {
  return putTicketAction(request, token, ticketId, 'assign', { assigneeId });
}

async function sendMessage(request, token, ticketId, { message, isInternalNote = false, file } = {}) {
  const multipart = {
    Message: message ?? '',
    IsInternalNote: String(isInternalNote),
  };
  if (file) multipart.File = file;

  const res = await request.post(`${API}/tickets/${ticketId}/messages`, {
    headers: authHeaders(token),
    multipart,
  });

  return { res, body: await readJson(res) };
}

/** Membawa tiket dari Open menjadi InProgress oleh agent pemilik divisinya. */
async function handOffToAgent(request, adminToken, endUserToken, agent, overrides = {}) {
  const ticketId = await createTicketExpectOk(request, endUserToken, overrides);
  const moved = await reassignTicket(request, adminToken, ticketId, agent.divisionId, 'Handoff fixture suite QA');
  // 409 = tiket sudah berada di divisi tujuan (mis. mapping kategori sudah tepat).
  if (![200, 204, 409].includes(moved.res.status())) {
    throw new Error(`Fixture reassign gagal (HTTP ${moved.res.status()}): ${JSON.stringify(moved.body)}`);
  }
  return ticketId;
}

module.exports = {
  API,
  uniqueSuffix,
  createTicket,
  createTicketExpectOk,
  getTicket,
  ticketState,
  putTicketAction,
  reassignTicket,
  assignTicket,
  sendMessage,
  handOffToAgent,
};
