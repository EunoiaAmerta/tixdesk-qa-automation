// Siklus hidup tiket end-to-end terhadap database asli:
// buat → klaim → resolve → tolak pesan saat Resolved → reopen.
const { test, expect } = require('@playwright/test');
const { API, loadTokens, authHeaders, uniqueEmail } = require('../helpers');

test.describe.serial('Ticket lifecycle (real DB)', () => {
  let adminToken;
  let endUserToken;
  let agentToken;
  let divisionId;
  let otherDivisionId;
  let agentOtherDivisionId;
  let ticketId;

  test.beforeAll(async ({ request }) => {
    const tokens = loadTokens();
    adminToken = tokens.admin;
    endUserToken = tokens.endUser;

    // Ambil divisi pertama untuk membuat agent uji
    const div = await request.get(`${API}/divisions`, {
      headers: authHeaders(adminToken),
    });
    expect(div.status()).toBe(200);
    const divBody = await div.json();
    const list = Array.isArray(divBody) ? divBody : divBody.data || divBody.items || [];
    expect(list.length, 'minimal ada satu divisi hasil seeder').toBeGreaterThan(0);
    divisionId = list[0].id || list[0].Id;

    // Buat agent baru lewat endpoint admin, lalu login sebagai agent tersebut
    const agentEmail = uniqueEmail('qa.agent');
    const agentPassword = 'QaAgent123!';
    const createAgent = await request.post(`${API}/users/agent`, {
      headers: authHeaders(adminToken),
      data: { name: 'QA Agent', email: agentEmail, password: agentPassword, divisionId },
    });
    expect([200, 201], `create agent: ${await createAgent.text()}`).toContain(createAgent.status());

    // Divisi kedua: dibutuhkan untuk menguji penjagaan lintas divisi.
    const second = list[1];
    if (second) {
      otherDivisionId = second.id || second.Id;
      const otherEmail = uniqueEmail('qa.agent.otherdiv');
      const createOther = await request.post(`${API}/users/agent`, {
        headers: authHeaders(adminToken),
        data: {
          name: 'QA Agent Divisi Lain',
          email: otherEmail,
          password: 'QaAgent123!',
          divisionId: otherDivisionId,
        },
      });
      expect([200, 201], `create agent divisi lain: ${await createOther.text()}`).toContain(createOther.status());
      const otherBody = await createOther.json();
      agentOtherDivisionId = otherBody.id || otherBody.Id || otherBody.data?.id;
    }

    // Satu-satunya login tambahan di suite ini (agent baru); jatah AuthPolicy tersisa aman.
    const agentLogin = await request.post(`${API}/Auth/login`, {
      data: { email: agentEmail, password: agentPassword },
    });
    expect(agentLogin.status(), await agentLogin.text()).toBe(200);
    agentToken = (await agentLogin.json()).token;
  });

  test('AC-10 End User membuat tiket → 201 + id', async ({ request }) => {
    const res = await request.post(`${API}/tickets`, {
      headers: authHeaders(endUserToken),
      multipart: {
        Title: `QA automation ticket ${Date.now()}`,
        Description: 'Tiket dibuat otomatis oleh suite Playwright untuk menguji alur state machine.',
        Category: 'Hardware',
        Priority: 'Medium',
      },
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.id).toBeTruthy();
    ticketId = body.id;
  });

  test('AC-11 tiket baru muncul di daftar agent dan berstatus Open', async ({ request }) => {
    // Tiket baru masuk ke divisi sesuai kategori; agent uji hanya melihat divisinya.
    // Admin memindahkan tiket ke divisi agent agar alur kerja realistis (handoff antar divisi).
    const reassign = await request.put(`${API}/tickets/${ticketId}/reassign`, {
      headers: authHeaders(adminToken),
      data: { targetDivisionId: divisionId, reason: 'Routing otomatis oleh suite QA ke divisi agent uji' },
    });
    expect([200, 204], `reassign: ${reassign.status()} — ${await reassign.text()}`).toContain(reassign.status());

    const res = await request.get(`${API}/tickets?page=1&pageSize=50`, {
      headers: authHeaders(agentToken),
    });
    expect(res.status()).toBe(200);
    const raw = JSON.stringify(await res.json());
    expect(raw).toContain(ticketId);

    const detail = await request.get(`${API}/tickets/${ticketId}`, {
      headers: authHeaders(agentToken),
    });
    expect(detail.status()).toBe(200);
    const text = JSON.stringify(await detail.json()).toLowerCase();
    expect(text).toContain('open');
  });

  test('AC-12 agent mengklaim tiket → status In Progress', async ({ request }) => {
    const res = await request.put(`${API}/tickets/${ticketId}/inprogress`, {
      headers: authHeaders(agentToken),
    });
    expect([200, 204]).toContain(res.status());

    const detail = await request.get(`${API}/tickets/${ticketId}`, {
      headers: authHeaders(agentToken),
    });
    const text = JSON.stringify(await detail.json()).toLowerCase();
    expect(text).toMatch(/inprogress|in progress/);
  });

  test('AC-13 agent me-resolve tiket → status Resolved', async ({ request }) => {
    const res = await request.put(`${API}/tickets/${ticketId}/resolve`, {
      headers: authHeaders(agentToken),
    });
    expect([200, 204]).toContain(res.status());

    const detail = await request.get(`${API}/tickets/${ticketId}`, {
      headers: authHeaders(agentToken),
    });
    const text = JSON.stringify(await detail.json()).toLowerCase();
    expect(text).toContain('resolved');
  });

  test('AC-14 End User tidak boleh mengirim pesan pada tiket Resolved (zero-trust)', async ({ request }) => {
    const res = await request.post(`${API}/tickets/${ticketId}/messages`, {
      headers: authHeaders(endUserToken),
      multipart: { Message: 'Pesan setelah resolved harus ditolak', IsInternalNote: 'false' },
    });
    expect(res.status(), `status aktual: ${res.status()} — ${await res.text()}`).toBe(400);
  });

  test('AC-15 End User reopen tiket Resolved → kembali In Progress', async ({ request }) => {
    const res = await request.post(`${API}/tickets/${ticketId}/reopen`, {
      headers: authHeaders(endUserToken),
      data: { message: 'Masih bermasalah, mohon dibuka kembali.' },
    });
    expect([200, 204], `reopen: ${res.status()} — ${await res.text()}`).toContain(res.status());

    const detail = await request.get(`${API}/tickets/${ticketId}`, {
      headers: authHeaders(endUserToken),
    });
    const text = JSON.stringify(await detail.json()).toLowerCase();
    expect(text).toMatch(/inprogress|in progress/);
  });

  test('AC-16 status-counts (Admin) mengembalikan angka konsisten', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);

    const body = await res.json();
    const data = body.data || body;
    const numbers = Object.values(data).filter((v) => typeof v === 'number');
    expect(numbers.length, `payload: ${JSON.stringify(data).slice(0, 200)}`).toBeGreaterThan(0);
    expect(numbers.every((n) => n >= 0)).toBe(true);
  });

  test('AC-17 End User tidak boleh mengakses status-counts (403)', async ({ request }) => {
    const res = await request.get(`${API}/tickets/status-counts`, {
      headers: authHeaders(endUserToken),
    });
    expect([401, 403]).toContain(res.status());
  });

  test('AC-18 analytics summaries (Admin) tersedia', async ({ request }) => {
    const res = await request.get(`${API}/analytics/summaries`, {
      headers: authHeaders(adminToken),
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toBeTruthy();
  });

  test('AC-19 Admin tidak dapat menugaskan agent dari divisi berbeda → 400', async ({ request }) => {
      test.skip(!agentOtherDivisionId, 'Butuh minimal 2 divisi untuk menguji penjagaan lintas divisi');
    
      // Tiket sendiri: test ini tidak bergantung pada AC-10.
      const created = await request.post(`${API}/tickets`, {
        headers: authHeaders(endUserToken),
        multipart: {
          Title: `QA cross-division ticket ${Date.now()}`,
          Description: 'Tiket khusus menguji penjagaan penugasan lintas divisi.',
          Category: 'Hardware',
          Priority: 'Medium',
        },
      });
      expect(created.status(), `create: ${await created.text()}`).toBe(201);
      const ownTicketId = (await created.json()).id;
    
      // Pastikan tiket berada di divisi agent pertama.
      const reassign = await request.put(`${API}/tickets/${ownTicketId}/reassign`, {
        headers: authHeaders(adminToken),
        data: { targetDivisionId: divisionId, reason: 'Siapkan tiket untuk uji lintas divisi' },
      });
      expect([200, 204], `reassign: ${reassign.status()} — ${await reassign.text()}`).toContain(reassign.status());
      
        // Inti uji: agent dari divisi lain tidak boleh ditugaskan.
        const res = await request.put(`${API}/tickets/${ownTicketId}/assign`, {
          headers: authHeaders(adminToken),
          data: { assigneeId: agentOtherDivisionId },
        });
      
        const body = await res.text();
        expect(res.status(), `status aktual: ${res.status()} — ${body}`).toBe(400);
        expect(body.toLowerCase()).toContain('divisi');
      });
  
});
