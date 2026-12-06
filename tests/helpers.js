/**
 * Membaca token hasil global-setup dan menyediakan header Authorization.
 */
const fs = require('fs');
const path = require('path');

const { requireEnv } = require('../lib/env');

const API = requireEnv('API_BASE_URL', 'mis. https://host-dev/api — lihat .env.example');
const TOKEN_FILE = path.join(__dirname, '..', '.auth', 'tokens.json');

function loadTokens() {
  if (!fs.existsSync(TOKEN_FILE)) {
    throw new Error('Token belum ada. Jalankan suite lewat ./run-tests.sh (globalSetup membuat token).');
  }
  return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf-8'));
}

function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

function uniqueEmail(prefix = 'qa.agent') {
  return `${prefix}.${Date.now()}@example.com`;
}

module.exports = { API, loadTokens, authHeaders, uniqueEmail };
