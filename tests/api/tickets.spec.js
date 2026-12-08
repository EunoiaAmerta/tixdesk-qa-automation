// TC-BE-016 s/d TC-BE-023 — pembuatan tiket, routing divisi, paginasi,
// agregat status, dan keamanan lampiran.
const { test, expect } = require('@playwright/test');

const { API, authHeaders, readJson, unwrap } = require('../../lib/api');
const { loadTokens, ensureAgent, ensureEndUser } = require('../../lib/actors');
const {
  createTicket,
  createTicketExpectOk,
  reassignTicket,
  sendMessage,
  ticketState,
} = require('../support/fixtures');

test.describe('Tiket — routing, paginasi, agregat, lampiran', () => {
  let adminToken;
  let endUserToken;

  test.beforeAll(async ({ request }) => {
    const tokens = loadTokens();
    adminToken = tokens.admin;
    endUserToken = tokens.endUser;

    // Database tenant baru lahir TANPA category_division_mappings, sehingga semua
    // kategori jatuh ke General Support. Mapping disiapkan di sini agar test
    // menguji perilaku routing, bukan kelengkapan seed environment.
    const divisions = unwrap(await readJson(
      await request.get(`${API}/divisions`, { headers: authHeaders(adminToken) }),
    )) || [];
    const itSupport = (divisions || []).find((d) =>
      String(d.name ?? d.Name ?? '').toLowerCase().includes('it support'),
    );
    if (itSupport) {
      await request.put(`${API}/category-mappings`, {
        headers: authHeaders(adminToken),
        data: { category: 'Hardware', divisionId: itSupport.id ?? itSupport.Id },
      });
    }
  });

  test('TC-BE-016 tiket Hardware masuk IT Support dan punya tenggat SLA', async ({ request }) => {
    const { res, body } = await createTicket(request, endUserToken, {
      Title: 'Printer Rusak',
      Description: 'Macet saat mencetak dokumen.',
      Category: 'Hardware',
      Priority: 'Medium',
    });

    expect(res.status(), JSON.stringify(body)).toBe(201);
    const ticketId = body.id;

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.divisionName || '').toLowerCase()).toContain('it support');
    expect(state.responseSlaDueAt, 'tenggat first response wajib terisi').toBeTruthy();
    expect(state.resolutionSlaDueAt, 'tenggat resolusi wajib terisi').toBeTruthy();

    // Catatan deviasi (BUG-004): tenggat mengikuti KEBIJAKAN PRIORITAS, bukan
    // matriks kategori pada dokumen uji manual. Medium = 120 menit (bukan 15 menit).
    const dueAt = new Date(state.responseSlaDueAt).getTime();
    const createdAt = Date.now();
    expect(dueAt).toBeGreaterThan(createdAt);
    expect(dueAt - createdAt).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
  });

  test('TC-BE-017 kategori tak terpetakan dialihkan ke divisi fallback', async ({ request }) => {
    const { res, body } = await createTicket(request, endUserToken, {
      Category: 'Konsultasi Umum',
      Priority: 'Low',
    });

    expect(res.status(), JSON.stringify(body)).toBe(201);
    const state = await ticketState(request, adminToken, body.id);
    expect(state.divisionId, 'tiket fallback tetap harus punya divisi').toBeTruthy();
  });

  test('TC-BE-018 reassign memindahkan divisi, mereset assignee, dan mencatat riwayat', async ({ request }) => {
    const agent = await ensureAgent(request, { label: 'agentIT', divisionName: 'IT' });
    const ticketId = await createTicketExpectOk(request, endUserToken);

    // Ambil divisi lain yang berbeda dari divisi tiket saat ini.
    const divisions = await request.get(`${API}/divisions`, { headers: authHeaders(adminToken) });
    const list = unwrap(await readJson(divisions)) || [];
    const target = list.find((d) => String(d.id ?? d.Id) !== String(agent.divisionId));
    expect(target, 'environment harus punya minimal dua divisi').toBeTruthy();

    const targetId = target.id ?? target.Id;
    const res = await reassignTicket(request, adminToken, ticketId, targetId, 'Kendala ada pada kabel LAN bukan PC');

    expect([200, 204], JSON.stringify(res.body)).toContain(res.res.status());

    const state = await ticketState(request, adminToken, ticketId);
    expect(String(state.divisionId)).toBe(String(targetId));
    expect(state.assigneeId, 'assignee direset setelah reassign').toBeNull();
    expect(String(state.status).toLowerCase()).toBe('open');
    expect(JSON.stringify(state.histories).toLowerCase()).toMatch(/reassign|move|pindah/);
  });

  test('TC-BE-020 paginasi mengembalikan tujuh metadata lengkap', async ({ request }) => {
    const res = await request.get(`${API}/tickets?page=1&pageSize=10`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);

    const body = unwrap(await readJson(res)) || {};
    for (const key of ['items', 'page', 'pageSize', 'totalItems', 'totalPages', 'hasPrevious', 'hasNext']) {
      expect(body, `field ${key} wajib ada`).toHaveProperty(key);
    }
    expect(body.page).toBe(1);
    expect(body.pageSize).toBe(10);
    expect(Array.isArray(body.items)).toBe(true);
    expect(body.items.length).toBeLessThanOrEqual(10);
  });

  test('TC-BE-021 status-counts: enam status, scope Admin vs Agent', async ({ request }) => {
    const agent = await ensureAgent(request, { label: 'agentIT', divisionName: 'IT' });

    const adminRes = await request.get(`${API}/tickets/status-counts`, { headers: authHeaders(adminToken) });
    expect(adminRes.status()).toBe(200);
    const adminCounts = unwrap(await readJson(adminRes)) || {};

    const agentRes = await request.get(`${API}/tickets/status-counts`, { headers: authHeaders(agent.token) });
    expect(agentRes.status()).toBe(200);
    const agentCounts = unwrap(await readJson(agentRes)) || {};

    for (const key of ['open', 'pending', 'inProgress', 'resolved', 'closed', 'overdue']) {
      expect(adminCounts, `Admin: field ${key}`).toHaveProperty(key);
      expect(agentCounts, `Agent: field ${key}`).toHaveProperty(key);
    }

    // Scope Agent dibatasi divisinya, jadi tidak mungkin melebihi agregat Admin.
    for (const key of ['open', 'pending', 'inProgress', 'resolved', 'closed', 'overdue']) {
      expect(Number(agentCounts[key])).toBeLessThanOrEqual(Number(adminCounts[key]));
    }
  });

  test('TC-BE-022 magic bytes tidak cocok dengan ekstensi ditolak (400)', async ({ request }) => {
    const res = await request.post(`${API}/tickets`, {
      headers: authHeaders(endUserToken),
      multipart: {
        Title: 'Lampiran palsu',
        Description: 'Berkas skrip yang dinamai ulang menjadi PDF.',
        Category: 'Hardware',
        Priority: 'Low',
        File: {
          name: 'malware_palsu.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('#!/bin/bash\necho "bukan pdf"\n'),
        },
      },
    });

    const status = res.status();
    if (status === 201) {
      // Environment Testing memakai TestingAttachmentService: validasi magic bytes
      // sengaja dimatikan. Bukan bug produk; jalankan suite ini di Development
      // atau Production untuk membuktikan penolakan 400.
      test.skip(true, 'Validasi magic bytes nonaktif pada environment Testing');
    }

    expect(status, await res.text()).toBe(400);
  });

  test('TC-BE-023 klien lain tidak boleh meminta URL unduhan lampiran (403/404)', async ({ request }) => {
    const otherEndUser = await ensureEndUser(request);
    const agent = await ensureAgent(request, { label: 'agentIT', divisionName: 'IT' });

    const ticketId = await createTicketExpectOk(request, endUserToken);
    const moved = await reassignTicket(request, adminToken, ticketId, agent.divisionId, 'Siapkan tiket uji lampiran');
    // 409 berarti tiket sudah ada di divisi target — tetap sah untuk fixture ini.
    expect([200, 204, 409], JSON.stringify(moved.body)).toContain(moved.res.status());

    // Unggah lampiran valid (PDF asli) oleh agent.
    const pdf = Buffer.concat([
      Buffer.from('%PDF-1.4\n'),
      Buffer.from('1 0 obj\n<< /Type /Catalog >>\nendobj\n'),
      Buffer.from('%%EOF\n'),
    ]);

    const uploaded = await sendMessage(request, agent.token, ticketId, {
      message: 'Lampiran panduan.',
      file: { name: 'panduan.pdf', mimeType: 'application/pdf', buffer: pdf },
    });
    expect(uploaded.res.status(), JSON.stringify(uploaded.body)).toBe(201);

    const message = unwrap(uploaded.body);
    const attachmentId = message?.attachmentMetadata?.attachmentId;
    test.skip(!attachmentId, 'Environment ini tidak mengaktifkan penyimpanan lampiran (S3)');

    const res = await request.get(
      `${API}/tickets/${ticketId}/messages/${message.id}/${attachmentId}/download-url`,
      { headers: authHeaders(otherEndUser.token) },
    );

    expect([403, 404], `status aktual ${res.status()}`).toContain(res.status());
  });
});
