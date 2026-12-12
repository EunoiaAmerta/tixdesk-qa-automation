# TixDesk — QA Automation Suite

Otomasi pengujian **TixDesk** dengan Playwright. Dua lapisan, satu repositori:

| Lapisan | Target | Butuh backend? | Butuh DB? |
|---|---|---|---|
| **API suite** | Backend ASP.NET Core `.NET 10` + PostgreSQL | Ya | Ya |
| **UI suite** | Web Admin React (Vite) | Tidak — seluruh `/api` dimock | Tidak |

Suite ini memetakan **78 test case** pada worksheet *Master Manual Testing & QA Plan*.
Saat ini **62 test berjalan otomatis** — 37 di lapisan API dan 25 di lapisan UI —
ditambah 3 test opt-in (2 negatif + 1 rate-limit). Pemetaan per kasus ada di
[`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md).

| Alat | Target | Status |
|---|---|---|
| Playwright | REST API + Web Admin | aktif — **37 test API + 25 test UI** (ditambah 3 test opt-in) |
| Maestro | Mobile Android | aktif di repo terpisah — [`EunoiaAmerta/tixdesk-qa-mobile`](https://github.com/EunoiaAmerta/tixdesk-qa-mobile), 22 flow lulus di perangkat |
| Manual | E2E lintas platform | sheet QA https://docs.google.com/spreadsheets/d/1eEYnfHhRNhjoMqtIVyvdREq-2tGMeI5OSVPp2OmLpQc/edit?usp=sharing |

Cakupan per kasus: [`docs/TEST_MATRIX.md`](docs/TEST_MATRIX.md).

---

## Mulai cepat

```bash
npm ci
npx playwright install chromium      # sekali saja
cp .env.example .env                 # lalu isi API_BASE_URL + akun seeder
```

`.env` masuk `.gitignore`. **Jangan pernah** menaruh kredensial di README, kode,
atau issue. Akun pendukung (agent & klien kedua) dibuat otomatis oleh suite dan
password-nya disimpan acak di `.auth/actors.json` (juga gitignored).

### Menjalankan

```bash
npm run test:api        # suite API inti (37 test)
npm run test:ui         # suite UI dengan API dimock (25 test)
npm run test:all        # keduanya
npm run list            # validasi seluruh spec tanpa menyentuh backend
npm run report          # buka laporan HTML
```

Per domain:

```bash
npm run test:auth        # TC-BE-001/002
npm run test:state       # TC-BE-004..010, 019
npm run test:messages    # TC-BE-011..015
npm run test:tickets     # TC-BE-016..023
npm run test:lifecycle   # alur end-to-end lama (siklus tiket penuh)
```

Dua suite memakai kuota login, jadi sengaja opt-in:

```bash
npm run test:negative    # password salah & register lemah
npm run test:rate-limit  # TC-BE-003 — 429 pada percobaan ke-6
```

Keduanya menunggu 60 detik lebih dulu karena `AuthPolicy` membatasi 5 login/menit/IP.

---

## Struktur

```
lib/
  api.js            primitif HTTP, decode JWT, login dengan penanganan 429
  actors.js         token per peran + provisioning akun uji (agent, klien kedua)
  env.js            pemuat .env tanpa dependensi
global-setup.js     warm-up + kontrak otorisasi + 2 login inti
tests/support/      fixture domain (createTicket, reassign, sendMessage, ...)
tests/api/          suite backend nyata
tests/ui/           suite antarmuka dengan API dimock (25 test):
                    login, route-guard, analytics (kartu & status-counts),
                    pagination daftar, matriks status, assignment, catatan internal
tests/fixtures/     mock-api.js (fake JWT, route mocking)
docs/TEST_MATRIX.md        78 kasus → status otomasi
docs/MOBILE_MAESTRO_PLAN.md rencana otomasi mobile (Maestro)
.github/workflows   CI: API bila secret tersedia, UI bila FRONTEND_REPO diset
```

## Prinsip yang dijaga

1. **Tanpa kredensial di repositori.** Semua akun dari environment; akun uji
   dibuat saat run dan password acak disimpan di `.auth/` (gitignored, mode 600).
2. **Tanpa mock di lapisan API.** Tujuannya membuktikan sistem yang benar-benar
   berjalan — konfigurasi, routing, otorisasi, persistensi — berperilaku sesuai janji.
3. **Kuota login dihormati.** `AuthPolicy` 5 login/menit/IP; setup hanya login dua
   kali, peran lain diprovisikan malas dan token di-cache.
4. **Bug terbuka tidak disembunyikan.** Perilaku yang belum sesuai dilaporkan lewat
   `test.fixme` dengan komentar bug ID, bukan dihapus atau dilonggarkan.

## Kontrak yang dikunci

- **State machine.** `Open` tidak bisa lompat ke `Resolved`; `Closed` hanya dari
  `Resolved`; pesan pada tiket `Resolved`/`Closed` ditolak `400` sebelum tersimpan.
- **Zero-trust.** Klien lain tidak bisa reopen tiket orang (`403`), agent divisi
  lain tidak bisa klaim (`403`), `status-counts` Agent dibatasi divisinya.
- **Pause/resume.** Agent hanya boleh menunda bila ia pengirim pesan publik terakhir,
  kalau tidak `409`.
- **Catatan internal.** End User yang memaksa `IsInternalNote=true` tetap disimpan
  `false`; balasan Admin pada tiket unassigned menjadi catatan internal (SB4-24).
- **Lampiran.** Magic bytes diperiksa: skrip yang dinamai `.pdf` ditolak `400`,
  dan URL unduhan tidak diberikan kepada klien yang bukan pemilik tiket.

## Deploy & CI

`ci.yml` menjalankan dua job:

- **api** — aktif bila secrets `API_BASE_URL`, `SEED_ADMIN_EMAIL`,
  `SEED_ADMIN_PASSWORD`, `SEED_ENDUSER_EMAIL`, `SEED_ENDUSER_PASSWORD` diisi.
  Tanpa secret, job hanya memvalidasi sintaks spec lalu lulus.
- **ui** — aktif bila variable `FRONTEND_REPO` diisi (mis. `EunoiaAmerta/tixdesk-frontend`)
  beserta secret `FRONTEND_CHECKOUT_TOKEN`. Frontend dijalankan sebagai `webServer`
  Playwright, API tetap dimock.

## Belum tercakup

- **Mobile (Flutter)** — Playwright tidak menyentuh APK. Dikerjakan terpisah dengan
  **Maestro** di repo [`tixdesk-qa-mobile`](https://github.com/EunoiaAmerta/tixdesk-qa-mobile)
  (22 flow lulus di perangkat fisik; satu temuan produk: chat tiket `Closed` tidak
  terkunci). Porsi API yang dipakai mobile sudah teruji di suite ini. Rencana awal
  tetap tersimpan di `docs/MOBILE_MAESTRO_PLAN.md`.
- **4 kasus Web Admin** yang tetap manual: logout FCM (TC-FE-003), warna SLA
  (TC-FE-009), kontrak admin-unassigned di UI (TC-FE-019), dan typing indicator
  SignalR (TC-FE-020). TC-FE-018 sudah otomatis lewat `tests/ui/chat-internal-note.spec.js`.
- **E2E lintas platform** (TC-E2E-001..010) — butuh backend + web + mobile sekaligus,
  termasuk verifikasi SignalR real-time.
