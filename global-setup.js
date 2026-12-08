// Global setup suite API: pastikan target hidup, lalu login sekali per peran inti.
//
// Hanya dua login di sini (Admin + End User). Peran lain (Agent, klien kedua)
// diprovisikan malas oleh lib/actors.js agar kuota AuthPolicy (5 login/menit/IP)
// tidak habis sebelum test berjalan.
const fs = require('fs');
const path = require('path');
const { request } = require('@playwright/test');

const { API, login } = require('./lib/api');
const { requireEnv } = require('./lib/env');

const AUTH_DIR = path.join(__dirname, '.auth');
const TOKENS_FILE = path.join(AUTH_DIR, 'tokens.json');

// Retry hanya untuk gangguan jaringan (DNS/timeout/koneksi), bukan status HTTP salah.
async function withRetry(label, fn, attempts = 5) {
  let lastErr;
  for (let i = 1; i <= attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const code = err?.code || err?.cause?.code || '';
      const retriable = ['EAI_AGAIN', 'ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED'].includes(code);
      console.warn(`[global-setup] ${label} gagal (${i}/${attempts}): ${code || err.message.split('\n')[0]}`);
      if (!retriable || i === attempts) throw err;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (i - 1)));
    }
  }
  throw lastErr;
}

module.exports = async function globalSetup() {
  const dns = require('dns').promises;
  const host = new URL(API).hostname;

  // 1) Nama host harus bisa di-resolve; kalau tidak, ini masalah jaringan, bukan API.
  try {
    await withRetry(`DNS ${host}`, () => dns.lookup(host), 5);
  } catch {
    throw new Error(
      `DNS gagal me-resolve ${host}. Ini masalah jaringan mesin, BUKAN bug API.\n` +
      'Coba ganti jaringan/DNS, atau jalankan suite dari mesin lain.',
    );
  }

  const context = await request.newContext();

  // 2) Warm-up: request pertama ke host remote bisa lambat (cold start).
  let healthy = false;
  for (let attempt = 1; attempt <= 3 && !healthy; attempt += 1) {
    try {
      const res = await context.get(`${API}/health`, { timeout: 45_000 });
      healthy = res.ok();
      console.log(`[global-setup] warm-up #${attempt}: HTTP ${res.status()}`);
    } catch (err) {
      console.warn(`[global-setup] warm-up #${attempt} gagal: ${err.message.split('\n')[0]}`);
    }
  }
  if (!healthy) {
    throw new Error(`Backend tidak sehat di ${API}/health — suite dihentikan sebelum test dijalankan.`);
  }

  // 3) Kontrak otorisasi dasar, tanpa memakai kuota login.
  const guard = await context.get(`${API}/tickets/status-counts`);
  if (![401, 403].includes(guard.status())) {
    await context.dispose();
    throw new Error(
      `Endpoint terproteksi mengembalikan HTTP ${guard.status()} tanpa token. ` +
      'Otorisasi environment ini tidak sesuai harapan; suite dihentikan.',
    );
  }

  // 4) Login setelah target terbukti hidup.
  const adminEmail = requireEnv('SEED_ADMIN_EMAIL');
  const adminPassword = requireEnv('SEED_ADMIN_PASSWORD');
  const endUserEmail = requireEnv('SEED_ENDUSER_EMAIL');
  const endUserPassword = requireEnv('SEED_ENDUSER_PASSWORD');

  const tokens = {
    admin: await login(context, { email: adminEmail, password: adminPassword }),
    endUser: await login(context, { email: endUserEmail, password: endUserPassword }),
    apiBase: API,
    createdAt: new Date().toISOString(),
  };

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  await context.dispose();
  console.log('[global-setup] token admin & end-user tersimpan di .auth/tokens.json');
};
