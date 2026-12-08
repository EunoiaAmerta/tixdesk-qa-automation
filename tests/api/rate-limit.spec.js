// Uji rate limiter AuthPolicy: 5 percobaan/menit per IP.
// Opt-in karena setelah limit tercapai, seluruh request login dari IP yang sama
// ditolak selama ~1 menit (menghalangi test lain).
const { test, expect } = require('@playwright/test');
const { API } = require('../helpers');

const enabled = process.env.RUN_RATE_LIMIT === '1';

test.describe('Rate limiting (AuthPolicy)', () => {
  test.skip(!enabled, 'Aktifkan dengan RUN_RATE_LIMIT=1 (memblokir login IP selama ~1 menit)');

  test('TC-BE-003 request ke-6 dalam < 60 detik → HTTP 429 RATE_LIMIT_EXCEEDED', async ({ request }) => {
    const statuses = [];
    let lastResponse;

    for (let i = 0; i < 6; i += 1) {
      lastResponse = await request.post(`${API}/Auth/login`, {
        data: { email: `nobody-${Date.now()}-${i}@example.com`, password: 'WrongPass123!' },
      });
      statuses.push(lastResponse.status());
    }

    expect(statuses.at(-1), `urutan status: ${statuses.join(', ')}`).toBe(429);

    const body = await lastResponse.json();
    expect(JSON.stringify(body)).toContain('RATE_LIMIT_EXCEEDED');
  });
});
