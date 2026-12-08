// Penyedia "aktor" uji: token per peran + akun pendukung yang dibuat sekali.
//
// Aturan yang dijaga file ini:
// 1. Tidak ada kredensial di dalam kode. Password akun uji dibuat acak saat run
//    pertama dan disimpan di .auth/actors.json (masuk .gitignore).
// 2. Login seminimal mungkin, karena AuthPolicy membatasi 5 request/menit/IP.
//    Token di-cache ke disk dan dipakai ulang bila masih berlaku.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { API, authHeaders, login, readJson, unwrap } = require('./api');
const { requireEnv } = require('./env');

const AUTH_DIR = path.join(__dirname, '..', '.auth');
const TOKENS_FILE = path.join(AUTH_DIR, 'tokens.json');
const ACTORS_FILE = path.join(AUTH_DIR, 'actors.json');

function readJsonFile(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600 });
}

function tokenStillValid(token, skewSeconds = 120) {
  if (!token) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf-8'),
    );
    return !payload.exp || payload.exp * 1000 > Date.now() + skewSeconds * 1000;
  } catch {
    return false;
  }
}

function loadTokens() {
  const tokens = readJsonFile(TOKENS_FILE, null);
  if (!tokens) {
    throw new Error('Token belum ada. Jalankan suite lewat globalSetup (npm test / ./run-tests.sh).');
  }
  return tokens;
}

const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** Password acak yang selalu memenuhi aturan register: huruf besar, angka, simbol. */
function newPassword() {
  const body = Array.from({ length: 16 }, () =>
    PASSWORD_ALPHABET[crypto.randomInt(PASSWORD_ALPHABET.length)],
  ).join('');
  return `Qa${body}9!`;
}

function actorCache() {
  return readJsonFile(ACTORS_FILE, {});
}

function saveActor(label, value) {
  const cache = actorCache();
  cache[label] = { ...cache[label], ...value };
  writeJsonFile(ACTORS_FILE, cache);
}

async function listDivisions(request, adminToken) {
  const res = await request.get(`${API}/divisions`, { headers: authHeaders(adminToken) });
  if (res.status() !== 200) {
    throw new Error(`Gagal memuat divisi (HTTP ${res.status()}).`);
  }
  const body = await readJson(res);
  const list = Array.isArray(body) ? body : unwrap(body) || body?.items || [];
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('Daftar divisi kosong — seeder divisi belum berjalan di environment ini.');
  }
  return list.map((d) => ({ id: d.id ?? d.Id, name: d.name ?? d.Name }));
}

/** Mencari divisi berdasarkan potongan nama; fallback ke indeks tertentu. */
function pickDivision(divisions, nameFragment, fallbackIndex = 0) {
  const found = divisions.find((d) =>
    String(d.name || '').toLowerCase().includes(nameFragment.toLowerCase()),
  );
  return found || divisions[fallbackIndex] || divisions[0];
}

async function findUserIdByEmail(request, adminToken, email) {
  const res = await request.get(`${API}/users`, { headers: authHeaders(adminToken) });
  if (res.status() !== 200) return null;
  const body = await readJson(res);
  const list = Array.isArray(body) ? body : unwrap(body) || body?.items || [];
  const match = (Array.isArray(list) ? list : []).find(
    (u) => String(u.email ?? u.Email ?? '').toLowerCase() === email.toLowerCase(),
  );
  return match ? (match.id ?? match.Id) : null;
}

/**
 * Akun agent milik divisi tertentu. Dibuat lewat endpoint Admin bila belum ada,
 * lalu token-nya di-cache sehingga run berikutnya tidak perlu login lagi.
 */
async function ensureAgent(request, { label = 'agent', divisionName = null, divisionId = null }) {
  const tokens = loadTokens();
  const cache = actorCache()[label];
  // Email unik per cache: menghindari tabrakan dengan akun lama yang passwordnya
  // tidak lagi diketahui (mis. .auth dihapus tetapi database tetap).
  const email = cache?.email || `qa.${label}.${Date.now().toString(36)}@example.com`;
  const password = cache?.password || newPassword();

  let token = cache?.token;
  if (tokenStillValid(token)) {
    return { email, password, token, userId: cache.userId, divisionId: cache.divisionId };
  }

  const divisions = await listDivisions(request, tokens.admin);
  const division = divisionId
    ? { id: divisionId, name: divisionName || 'division' }
    : pickDivision(divisions, divisionName || 'IT');

  const created = await request.post(`${API}/users/agent`, {
    headers: authHeaders(tokens.admin),
    data: { name: `QA ${label}`, email, password, divisionId: division.id },
  });

  // 201 = akun baru; 400/409 = akun sudah ada dari run sebelumnya.
  if (![201, 200, 400, 409].includes(created.status())) {
    throw new Error(`Gagal membuat agent ${email}: HTTP ${created.status()} ${await created.text()}`);
  }

  // Password lama mungkin tidak sama bila akun sudah ada sebelumnya.
  if (created.status() === 400 || created.status() === 409) {
    const body = await created.text();
    if (!/sudah|exists|duplicate/i.test(body)) {
      // Bukan karena duplikat: tetap lanjut ke login, biarkan login yang bicara.
      console.warn(`[actors] pembuatan agent ${email}: HTTP ${created.status()} ${body.slice(0, 160)}`);
    }
  }

  token = await login(request, { email, password });
  const userId = await findUserIdByEmail(request, tokens.admin, email);

  saveActor(label, { email, password, token, userId, divisionId: division.id, divisionName: division.name });
  return { email, password, token, userId, divisionId: division.id, divisionName: division.name };
}

/** End-user kedua: dipakai untuk uji BOLA (klien lain tidak boleh menyentuh tiket orang). */
async function ensureEndUser(request, { label = 'endUserOther' } = {}) {
  const cache = actorCache()[label];
  const email = cache?.email || `qa.${label.toLowerCase()}.${Date.now().toString(36)}@example.com`;
  const password = cache?.password || newPassword();

  if (tokenStillValid(cache?.token)) {
    return { email, password, token: cache.token, userId: cache.userId };
  }

  await request.post(`${API}/Auth/register`, {
    data: { email, password, fullName: `QA ${label}` },
  });

  const token = await login(request, { email, password });
  const tokens = loadTokens();
  const userId = await findUserIdByEmail(request, tokens.admin, email);

  saveActor(label, { email, password, token, userId });
  return { email, password, token, userId };
}

module.exports = {
  loadTokens,
  listDivisions,
  pickDivision,
  ensureAgent,
  ensureEndUser,
  findUserIdByEmail,
  tokenStillValid,
  AUTH_DIR,
};
