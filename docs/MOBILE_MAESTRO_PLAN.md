# Rencana Otomasi Mobile — Maestro

Keputusan PO: **mobile (Flutter) diuji terpisah memakai Maestro.** Playwright tetap
fokus ke API dan Web Admin.

> **Fondasi sudah dibuat:** https://github.com/EunoiaAmerta/tixdesk-qa-mobile
> (private, branch `develop`). Isinya `config.yaml`, `subflows/login.yaml`, dua flow
> login, `docs/MATRIX.md` 24 kasus, dan CI emulator. Dokumen ini menjelaskan
> rencana lengkapnya; eksekusi di perangkat menunggu APK + emulator.

## Kenapa Maestro, bukan Playwright

Playwright mengemudikan browser. APK Flutter tidak punya DOM, jadi tidak bisa
disentuh. Maestro mengemudikan perangkat/emulator lewat accessibility tree, menulis
flow dalam YAML, dan tidak butuh menyisipkan kode uji ke dalam aplikasi — cocok
untuk tim kecil yang ingin cepat menambah kasus.

| Aspek | Playwright (sekarang) | Maestro (rencana) |
|---|---|---|
| Target | Web Admin + REST API | APK Android (Flutter) |
| Bahasa | JavaScript | YAML (deklaratif) |
| Butuh build khusus? | Tidak | Tidak (pakai APK rilis/staging) |
| Paling kuat di | Kontrak HTTP, DOM, network mocking | Alur layar, gestur, notifikasi |

## Cakupan: 24 kasus TC-MOB

Kasus mobile di sheet terbagi empat kelompok. Pemetaan awal:

| Kelompok | Kasus | Strategi Maestro |
|---|---|---|
| Authentication | TC-MOB-001..003 | Flow login/logout, sesi tersimpan, akun nonaktif |
| Ticket Creation | TC-MOB-004..006 | Form tiket, lampiran (kamera/galeri), validasi field |
| Ticket List | TC-MOB-007..009 | Daftar, filter status, pull-to-refresh |
| State Machine | TC-MOB-010..016 | Klaim, resolve, close, reopen dari sisi End User/Agent |
| Chat | TC-MOB-017..022 | Kirim pesan, catatan internal, banner terkunci |
| Division Routing | TC-MOB-023..024 | Tiket masuk divisi yang benar |

Catatan dari sheet: TC-MOB-019/020/022 **blocked** karena composer mobile belum
punya tombol catatan internal (BUG-009/BUG-010/BUG-012). Flow-nya ditulis
`# SKIP` beserta bug ID sampai fitur itu ada. TC-MOB-004 (BUG-008, kamera) sama.

## Struktur yang diusulkan

```
tixdesk-qa-mobile/
  flows/
    auth/           login.yaml, logout.yaml, session.yaml
    tickets/        create.yaml, list.yaml, filter.yaml
    state/          claim.yaml, resolve.yaml, close.yaml, reopen.yaml
    chat/           send.yaml, internal-note.yaml, locked.yaml
    routing/        division.yaml
  subflows/         login-as.yaml, open-ticket.yaml, seed-ticket.yaml
  fixtures/         data uji (judul, deskripsi) — tanpa kredensial
  .maestro/         config.yaml (appId, env)
  scripts/          run.sh, seed.sh
  docs/             MATRIX.md (24 kasus → flow), TROUBLESHOOTING.md
```

Prinsip yang sama dengan suite Playwright:

1. **Tanpa kredensial di repo.** Email/password dari env (`MAESTRO_*`), file `.env`
   gitignored.
2. **Data uji ber-prefix** (`MOB-QA-<timestamp>`) supaya bisa dibersihkan.
3. **Target backend eksplisit.** APK staging diarahkan ke backend dev lewat
   `--dart-define` saat build, bukan hardcode di flow.
4. **Bug terbuka ditandai, bukan dihapus** — `runFlow: when: false` + komentar bug ID.

## Tahapan

**Fase 1 — fondasi (½ hari)**
- Pasang Maestro CLI + emulator (AVD API 34) atau perangkat fisik.
- Satu flow login sukses/gagal sebagai bukti rantai jalan.
- `login-as.yaml` sebagai subflow bersama.

**Fase 2 — alur inti (1–2 hari)**
- Creation, list, chat kirim pesan.
- State machine POV End User: reopen, close.

**Fase 3 — state machine POV Agent (1 hari)**
- Klaim, resolve, pending/resume.
- Butuh dua akun; subflow login berganti peran.

**Fase 4 — CI (½ hari)**
- Job `mobile` dengan emulator (ubuntu-latest + `reactivecircus/android-emulator-runner`)
  atau Maestro Cloud bila ingin tanpa emulator.
- Artefak: screenshot + laporan JUnit.

## Yang tetap manual

- Notifikasi push FCM (butuh Google Play Services + akun Firebase nyata).
- SignalR typing indicator lintas dua perangkat.
- Responsivitas/estetika layar.
- Uji lapangan: pameran/expo (SB5-25).

## Prasyarat sebelum Fase 1

- APK staging dengan `appId` stabil (`com.tixdesk.app`).
- Akun uji Agent + End User di backend target (bukan produksi).
- Emulator/perangkat dengan Play Services aktif.
- Kesepakatan: apakah flow ditulis untuk APK rilis atau debug — Maestro bekerja di
  keduanya, tetapi debug lebih cepat memasang.
