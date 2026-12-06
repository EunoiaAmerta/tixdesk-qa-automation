// Login sekali per role, simpan token ke .auth/tokens.json.
// Alasan: AuthPolicy membatasi 5 request login/menit/IP, sehingga suite tidak
// boleh menghabiskan kuotanya sendiri.
const fs = require('fs');
const path = require('path');
const { requireEnv } = require('./lib/env');

const API = requireEnv('API_BASE_URL', 'mis. https://host-dev/api');

const accounts = {
  admin: {
    email: requireEnv('SEED_ADMIN_EMAIL'),
    password: requireEnv('SEED_ADMIN_PASSWORD'),
  },
  endUser: {
    email: requireEnv('SEED_ENDUSER_EMAIL'),
    password: requireEnv('SEED_ENDUSER_PASSWORD'),
  },
};

// Retry hanya untuk gangguan jaringan (DNS/timeout/koneksi), bukan untuk status HTTP salah.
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

async function loginOnce(context, creds) {
  const res = await withRetry(`login ${creds.email}`, () =>
    context.post(`${API}/Auth/login`, { data: creds })
  );
  if (res.status() !== 200) {
    throw new Error(`[global-setup] login gagal (HTTP ${res.status()}): ${await res.text()}`);
  }
  const body = await res.json();
  return body.token || body.accessToken;
}

module.exports = async function globalSetup() {
  const { request } = require('@playwright/test');
  const dns = require('dns').promises;
  const host = new URL(API).hostname;

  // 1) Nama host harus bisa di-resolve; kalau tidak, ini masalah jaringan, bukan API.
  try {
    await withRetry(`DNS ${host}`, () => dns.lookup(host), 5);
  } catch {
    throw new Error(
      `DNS gagal me-resolve ${host}. Ini masalah jaringan mesin, BUKAN bug API.\n` +
      'Coba ganti jaringan/DNS, atau jalankan suite dari mesin lain.'
    );
  }

  const context = await request.newContext(API);

  // 2) Warm-up: request pertama ke host remote bisa lambat (cold start).
  const healthUrl = `${API}/health`;
  let healthy = false;
  for (let attempt = 1; attempt <= 3 && !healthy; attempt += 1) {
    try {
      const res = await context.get(healthUrl, { timeout: 45_000 });
      healthy = res.ok();
      console.log(`[global-setup] warm-up #${attempt}: HTTP ${res.status()}`);
    } catch (err) {
      console.warn(`[global-setup] warm-up #${attempt} gagal: ${err.message.split('\n')[0]}`);
    }
  }
  if (!healthy) {
    throw new Error(`Backend tidak sehat di ${healthUrl} — suite dihentikan sebelum test dijalankan.`);
  }

  // 3) Login setelah target terbukti hidup.
  const tokens = {
    admin: await loginOnce(context, accounts.admin),
    endUser: await loginOnce(context, accounts.endUser),
    createdAt: new Date().toISOString(),
  };

  const dir = path.join(__dirname, '.auth');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'tokens.json'), JSON.stringify(tokens, null, 2));
  await context.dispose();
  console.log('[global-setup] token admin & end-user tersimpan');
};
