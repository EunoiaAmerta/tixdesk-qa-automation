// Helper bersama untuk suite UI TixDesk Web Admin.
//
// Suite UI berjalan TANPA backend: seluruh panggilan /api dimock di level network.
// Tujuannya mengunci kontrak perilaku antarmuka (pesan error, redirect, guard)
// secara deterministik. Untuk kontrak backend yang sebenarnya, pakai suite API.
const API_GLOB = '**://*/api/**';

/** Password dummy: nilai apa pun diterima karena API dimock. Jangan pakai kredensial asli. */
const DUMMY_PASSWORD = process.env.QA_UI_DUMMY_PASSWORD || 'dummy-pass-123!';
const DUMMY_EMAIL = process.env.QA_UI_DUMMY_EMAIL || 'admin@example.com';

/** Membuat JWT dummy (unsigned) agar ProtectedRoute & Login bisa membaca claim role. */
function fakeJwt(claims = { role: 'Admin', sub: 'user-admin-1', email: DUMMY_EMAIL }) {
  const b64 = (obj) =>
    Buffer.from(JSON.stringify(obj))
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const payload = b64({ ...claims, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${header}.${payload}.signature-not-verified`;
}

/** Menanam token sebelum aplikasi dimuat (mensimulasikan sesi login). */
async function seedAdminSession(page, claims) {
  const token = fakeJwt(claims);
  await page.addInitScript((t) => window.localStorage.setItem('token', t), token);
  return token;
}

/**
 * Mock seluruh panggilan API.
 * `overrides` memetakan path endpoint -> { status, body } agar tiap test bisa
 * mengubah satu respons tanpa menyentuh sisanya.
 */
async function mockApi(page, overrides = {}) {
  const defaults = {
    '/Auth/login': { status: 200, body: { token: fakeJwt(), email: DUMMY_EMAIL, role: 'Admin' } },
    '/tickets/status-counts': {
      status: 200,
      body: { data: { open: 12, pending: 2, inProgress: 5, resolved: 30, closed: 9, overdue: 1 } },
    },
    '/analytics/summaries': {
      status: 200,
      body: { data: { totalTickets: 56, avgResponseMinutes: 18, avgResolutionMinutes: 240, slaCompliance: 92.5 } },
    },
    '/analytics/response-trend': { status: 200, body: { data: [] } },
    '/analytics/agent-performance': { status: 200, body: { data: [] } },
  };

  await page.route(API_GLOB, async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace('/api', '');
    const rule = overrides[path] || defaults[path] || { status: 200, body: { data: [] } };

    if (typeof rule === 'function') return rule(route);

    await route.fulfill({
      status: rule.status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(rule.body ?? {}),
    });
  });
}

module.exports = { API_GLOB, DUMMY_EMAIL, DUMMY_PASSWORD, fakeJwt, seedAdminSession, mockApi };
