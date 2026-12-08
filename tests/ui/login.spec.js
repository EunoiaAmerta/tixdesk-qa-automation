// TC-FE-001..004 — login Web Admin (API dimock).
//
// Yang diuji adalah perilaku antarmuka: pesan error, penolakan non-admin,
// penyimpanan token, dan redirect pasca-login. Kredensial tidak pernah nyata:
// nilai password berasal dari env dummy karena backend tidak disentuh.
const { test, expect } = require('@playwright/test');
const { mockApi, fakeJwt, DUMMY_EMAIL, DUMMY_PASSWORD } = require('../fixtures/mock-api');

test.describe('Login — Web Admin', () => {
  test('TC-FE-001 kredensial salah menampilkan pesan error dan tetap di /login', async ({ page }) => {
    await mockApi(page, {
      '/Auth/login': { status: 401, body: { message: 'Email atau password salah!' } },
    });

    await page.goto('/login');
    await page.fill('input[name="email"]', DUMMY_EMAIL);
    await page.fill('input[name="password"]', 'wrong-password');
    await page.click('button[type="submit"]');

    await expect(page.getByText('Email atau password salah!')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-FE-002 HTTP 429 memunculkan pesan cooldown 5 menit', async ({ page }) => {
    await mockApi(page, {
      '/Auth/login': {
        status: 429,
        body: { errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Too many attempts.' },
      },
    });

    await page.goto('/login');
    await page.fill('input[name="email"]', DUMMY_EMAIL);
    await page.fill('input[name="password"]', DUMMY_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(
      page.getByText(/Terlalu banyak percobaan login gagal\. Harap tunggu 5 menit/i),
    ).toBeVisible();
  });

  test('TC-FE-003 akun non-admin ditolak walau kredensial valid', async ({ page }) => {
    await mockApi(page, {
      '/Auth/login': { status: 200, body: { token: fakeJwt({ role: 'Agent', sub: 'agent-1' }) } },
    });

    await page.goto('/login');
    await page.fill('input[name="email"]', 'agent@example.com');
    await page.fill('input[name="password"]', DUMMY_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page.getByText('Maaf, Anda bukan Admin.')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-FE-004 login admin valid menyimpan token dan masuk Analytics', async ({ page }) => {
    await mockApi(page);

    await page.goto('/login');
    await page.fill('input[name="email"]', DUMMY_EMAIL);
    await page.fill('input[name="password"]', DUMMY_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/admin\/analytics/);
    const token = await page.evaluate(() => window.localStorage.getItem('token'));
    expect(token, 'token JWT harus tersimpan di localStorage setelah login').toBeTruthy();
  });
});
