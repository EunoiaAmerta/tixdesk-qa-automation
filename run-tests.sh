#!/usr/bin/env bash
# Pembungkus tipis di atas Playwright. Tidak menyimpan kredensial apa pun:
# seluruh nilai dibaca dari .env (gitignored) atau environment shell.
set -euo pipefail

cd "$(dirname "$0")"

usage() {
  cat <<'USAGE'
Pemakaian: ./run-tests.sh [api|ui|all|list|negative|rate-limit] [argumen playwright lain...]

  api         suite API terhadap backend nyata (default)
  ui          suite UI Web Admin dengan API dimock
  all         api lalu ui
  list        validasi sintaks seluruh spec tanpa menyentuh backend
  negative    uji negatif auth (menunggu kuota login)
  rate-limit  uji 429 (menunggu kuota login)

Contoh:
  ./run-tests.sh api auth.spec.js
  ./run-tests.sh ui --headed
USAGE
}

mode="${1:-api}"
shift || true

if [[ ! -f .env && "${mode}" != "ui" && "${mode}" != "list" ]]; then
  echo "Berkas .env belum ada. Salin .env.example menjadi .env lalu isi nilainya." >&2
  exit 1
fi

case "${mode}" in
  api)        exec npx playwright test "$@" ;;
  ui)         exec npx playwright test --config=playwright.ui.config.js "$@" ;;
  all)        npx playwright test "$@"; exec npx playwright test --config=playwright.ui.config.js ;;
  list)       exec npx playwright test --list "$@" ;;
  negative)   sleep 60; exec npx playwright test --config=playwright.negative.config.js "$@" ;;
  rate-limit) sleep 60; exec env RUN_RATE_LIMIT=1 npx playwright test --config=playwright.ratelimit.config.js "$@" ;;
  -h|--help)  usage ;;
  *)          usage; exit 1 ;;
esac
