// Pemuat .env sederhana tanpa dependensi (tanpa dotenv).
// Tujuan: kredensial & URL backend tidak pernah ditulis di kode/commit.
const fs = require('fs');
const path = require('path');

const ENV_FILE = path.join(__dirname, '..', '.env');

function loadEnv() {
  if (!fs.existsSync(ENV_FILE)) return;
  for (const raw of fs.readFileSync(ENV_FILE, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnv();

function getEnv(name) {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : undefined;
}

function requireEnv(name, hint = '') {
  const value = getEnv(name);
  if (!value) {
    throw new Error(
      `Environment variable ${name} belum diset${hint ? ` (${hint})` : ''}.\n` +
      'Salin .env.example menjadi .env lalu isi nilainya.'
    );
  }
  return value;
}

module.exports = { requireEnv, getEnv, loadEnv };
