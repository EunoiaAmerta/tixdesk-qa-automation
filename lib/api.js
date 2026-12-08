// Primitif HTTP bersama untuk seluruh suite API.
// Tidak ada kredensial di file ini: semuanya datang dari environment.
const { requireEnv } = require('./env');

const API = requireEnv('API_BASE_URL', 'mis. https://host-dev/api — lihat .env.example').replace(/\/+$/, '');

const JSON_HEADERS = { Accept: 'application/json' };

function authHeaders(token, extra = {}) {
  return { ...JSON_HEADERS, Authorization: `Bearer ${token}`, ...extra };
}

function decodeJwt(token) {
  const part = token.split('.')[1];
  if (!part) throw new Error('Token bukan JWT yang valid.');
  const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(Buffer.from(normalized, 'base64').toString('utf-8'));
}

function roleOf(token) {
  const payload = decodeJwt(token);
  const raw =
    payload.role ??
    payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
  return String(Array.isArray(raw) ? raw[0] : raw ?? '').toLowerCase();
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Login dengan penanganan AuthPolicy (5 request/menit/IP).
 * Saat 429 terjadi, suite menunggu jendela rate limit lewat lalu mencoba sekali lagi.
 * Ini mencegah satu login yang terlalu cepat menggagalkan seluruh run.
 */
async function login(
  request,
  { email, password },
  { waitOn429 = true, maxWaitMs = 75_000 } = {},
) {
  const started = Date.now();

  for (;;) {
    const res = await request.post(`${API}/Auth/login`, { data: { email, password } });

    if (res.status() === 200) {
      const body = await res.json();
      const token = body.token || body.accessToken;
      if (!token) throw new Error(`Login ${email} sukses tetapi tidak mengembalikan token.`);
      return token;
    }

    const body = await res.text();
    const rateLimited = res.status() === 429;
    if (!rateLimited || !waitOn429 || Date.now() - started > maxWaitMs) {
      throw new Error(`Login ${email} gagal (HTTP ${res.status()}): ${body.slice(0, 300)}`);
    }

    // AuthPolicy memakai jendela 1 menit; tunggu hingga jendela bergulir.
    await sleep(62_000);
  }
}

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

/** Respon sukses bisa dibungkus { data: ... } atau dikirim apa adanya. */
function unwrap(body) {
  if (body && typeof body === 'object' && 'data' in body && body.data !== null) return body.data;
  return body;
}

module.exports = { API, JSON_HEADERS, authHeaders, decodeJwt, roleOf, login, readJson, unwrap, sleep };
