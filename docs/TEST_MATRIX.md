# Matriks Cakupan Otomasi — 78 Test Case

Sumber: worksheet **TixDesk - Master Manual Testing & QA Plan**
(Backend 23 · Web Admin 21 · Mobile 24 · E2E 10 = 78 kasus).

Pembagian alat (keputusan PO):

- **Playwright** → REST API + Web Admin
- **Maestro** → Mobile Android (rencana: [`MOBILE_MAESTRO_PLAN.md`](MOBILE_MAESTRO_PLAN.md))
- **Manual** → E2E lintas platform

Ringkasan:

| Platform | Kasus | Terotomasi | Keterangan |
|---|---|---|---|
| Backend REST API | 23 | 23 | Semua kasus punya penutup otomatis |
| Web Admin (FE) | 21 | 14 (+2 sebagian) | 5 sisanya manual karena butuh SignalR/visual |
| Mobile App (Android) | 24 | 0 | Rencana Maestro, belum dimulai |
| E2E Integration | 10 | 0 | Butuh tiga platform sekaligus |
| **Total** | **78** | **37 (+2 sebagian)** | |

Hasil eksekusi terakhir terhadap backend lokal (PostgreSQL 18.6, `Testing`,
database dimigrasi dari nol) + Vite dev server:

| Suite | Hasil |
|---|---|
| API | **36 passed**, 1 skipped, 0 failed |
| UI | **22 passed**, 1 skipped, 0 failed (23 test) |

Skip bersifat environment, bukan kegagalan:

- **TC-BE-022** — `TestingAttachmentService` mematikan validasi magic bytes pada
  environment Testing.
- **BUG-005 [harapan]** — `test.fixme`, aktif setelah perbaikan Analytics dirilis.

`test.fail` yang lulus berarti bug **terkonfirmasi masih ada**: BUG-006, BUG-007,
dan temuan matriks status Open. Begitu bug diperbaiki, test itu gagal dan menandakan
tandanya harus dicabut.

## Backend REST API — 23 kasus

| Test ID | Modul | Skenario | Status manual | Otomasi |
|---|---|---|---|---|
| TC-BE-001 | Authentication | Login dengan email dan kata sandi yang valid | Pass | `tests/api/auth.spec.js` |
| TC-BE-002 | Authentication | Login dengan kata sandi salah | Pass | `tests/api/auth.spec.js` |
| TC-BE-003 | Security | Proteksi serangan brute force login via rate limiter (AuthPolicy) | Pass | `tests/api/rate-limit.spec.js` (opt-in) |
| TC-BE-004 | State Machine | Agent mengklaim tiket berstatus Open milik divisinya menjadi In Progress | Fail | `tests/api/state-machine.spec.js` |
| TC-BE-005 | State Machine | Zero Trust Admin: Admin dilarang menyelesaikan tiket yang masih berstatus Open | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-006 | State Machine | Zero Trust Admin: Admin dilarang menutup tiket yang belum diselesaikan (masih In Progress) | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-007 | State Machine | Agent menunda tiket (Pending) setelah mengirimkan pesan klarifikasi publik | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-008 | State Machine | Agent dilarang menunda tiket jika pesan publik terakhir berasal dari klien | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-009 | State Machine | Admin melanjutkan penanganan tiket yang tertunda (Resume from Pending) | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-010 | Security | Pengguna lain mencoba mengajukan Reopen pada tiket Resolved milik orang lain | Fail | `tests/api/state-machine.spec.js` |
| TC-BE-011 | Chat | Agent mengirim catatan internal pada tiket aktif | Pass | `tests/api/messages.spec.js` |
| TC-BE-012 | Security | End User mencoba menyelipkan parameter IsInternalNote = true secara paksa | Pass | `tests/api/messages.spec.js` |
| TC-BE-013 | Chat | Server-Side Guard: Penolakan pengiriman pesan pada tiket berstatus Resolved (Fail-Fast) | Pass | `tests/api/messages.spec.js` |
| TC-BE-014 | Chat | Server-Side Guard: Penolakan pengiriman pesan pada tiket berstatus Closed | Pass | `tests/api/messages.spec.js` |
| TC-BE-015 | Chat | Admin membalas chat publik pertama pada tiket unassigned tanpa auto-assign | Fail | `tests/api/messages.spec.js` |
| TC-BE-016 | Division Routing | Pembuatan tiket baru dengan kategori terpetakan resmi (Hardware) | Fail | `tests/api/tickets.spec.js` |
| TC-BE-017 | Division Routing | Pembuatan tiket dengan kategori yang belum terpetakan (Fallback Routing) | Pass | `tests/api/tickets.spec.js` |
| TC-BE-018 | Division Routing | Admin memindahkan tiket ke divisi baru disertai alasan mutasi (Reassign) | Pass | `tests/api/tickets.spec.js` |
| TC-BE-019 | Security | Agent mencoba mengambil (claim) tiket milik divisi lain via pemanggilan API langsung | Pass | `tests/api/state-machine.spec.js` |
| TC-BE-020 | Pagination | Paginasi server-side pada daftar tiket dengan metadata lengkap | Pass | `tests/api/tickets.spec.js` |
| TC-BE-021 | Analytics | Agregat status-counts tiket dengan pemisahan scope Admin vs Agent | Pass | `tests/api/tickets.spec.js` |
| TC-BE-022 | Attachments | Inspeksi biner MIME magic bytes: Menolak upload file executable yang di-rename menjadi PDF | Pass | `tests/api/tickets.spec.js` |
| TC-BE-023 | Security | Otorisasi unduhan lampiran: Mencegah Klien B mengunduh lampiran milik tiket Klien A | Pass | `tests/api/tickets.spec.js` |

## Web Admin (FE) — 21 kasus

| Test ID | Modul | Skenario | Status manual | Otomasi |
|---|---|---|---|---|
| TC-FE-001 | Authentication | Validasi login dengan kata sandi salah pada portal Web Admin | Pass | `tests/ui/login.spec.js` |
| TC-FE-002 | Authentication | Penanganan rate limiter saat spam klik tombol login di Web Admin | Pass | `tests/ui/login.spec.js` |
| TC-FE-003 | Authentication | Logout dari Web Admin memanggil pembersihan registrasi perangkat FCM | Pass | manual (logout FCM) |
| TC-FE-004 | Dashboard | Render 6 kartu status antrean tiket dengan kode warna Tailwind yang presisi | Pass | `tests/ui/analytics-cards.spec.js` |
| TC-FE-005 | Dashboard | Penanganan kegagalan memuat ringkasan status antrean tiket | Fail | `tests/ui/analytics-status-counts.spec.js` |
| TC-FE-006 | Dashboard | Responsivitas grid kartu antrean pada berbagai ukuran resolusi layar | Pass | `tests/ui/analytics-cards.spec.js` |
| TC-FE-007 | Ticket List | Kontrol paginasi server-side Previous, Next, dan indikator halaman | Pass | `tests/ui/ticket-list-pagination.spec.js` |
| TC-FE-008 | Ticket List | Reset posisi paginasi ke halaman 1 saat filter atau pencarian diubah | Pass | `tests/ui/ticket-list-pagination.spec.js` |
| TC-FE-009 | Ticket List | Visualisasi SLA Traffic Light pada kolom batas waktu (Response & Resolution) | Pass | manual (warna SLA traffic light) |
| TC-FE-010 | Ticket Detail | Tindakan Admin melanjutkan tiket tertunda melalui tombol Resume (POV Admin) | Pass | sebagian: `tests/ui/ticket-status-matrix.spec.js` (aturan Resume) |
| TC-FE-011 | Ticket Detail | Tindakan Admin menyelesaikan tiket In Progress melalui tombol Resolve (POV Admin) | Pass | sebagian: `tests/ui/ticket-status-matrix.spec.js` (aturan Resolve) |
| TC-FE-012 | Ticket Detail | Tindakan Admin menutup tiket Resolved secara permanen melalui tombol Close | Pass | `tests/ui/ticket-status-matrix.spec.js` |
| TC-FE-013 | Ticket Detail | Zero Trust FSM: Tiket berstatus Open tidak menampilkan tombol Resolve atau Close | Pass | `tests/ui/ticket-status-matrix.spec.js` (test.fail — temuan) |
| TC-FE-014 | Ticket Detail | Penugasan agen (Assign Agent) terisolasi hanya pada staf divisi tiket terkait | Fail | `tests/ui/ticket-detail-assignment.spec.js` (test.fail — BUG-006) |
| TC-FE-015 | Ticket Detail | Pemindahan tiket ke divisi lain (Reassign) mewajibkan pengisian alasan mutasi | Fail | `tests/ui/ticket-detail-assignment.spec.js` (test.fail — BUG-007) |
| TC-FE-016 | Chat | Penutupan formulir chat saat membuka tiket berstatus Resolved (Banner Terkunci) | Pass | `tests/ui/ticket-status-matrix.spec.js` |
| TC-FE-017 | Chat | Penutupan permanen formulir chat saat membuka tiket berstatus Closed | Pass | `tests/ui/ticket-status-matrix.spec.js` |
| TC-FE-018 | Chat | Pembedaan visual pesan catatan internal (Internal Note) pada linimasa chat | Pass | manual (gaya visual catatan internal) |
| TC-FE-019 | Chat | Penguncian pesan Admin pada tiket unassigned otomatis dipaksa menjadi Internal Note | Pass | manual di UI (kontrak backend: TC-BE-015) |
| TC-FE-020 | Chat | Indikator pengetikan real-time SignalR dari pelapor (Typing Indicator) | Pass | manual (typing indicator SignalR) |
| TC-FE-021 | Analytics | Ekspor data analitik performa ke berkas arsip ZIP berisi 4 lembar kerja CSV | Pass | `tests/ui/analytics-cards.spec.js` |

## Mobile App (Android) — 24 kasus

| Test ID | Modul | Skenario | Status manual | Otomasi |
|---|---|---|---|---|
| TC-MOB-001 | Authentication | Login EndUser vs Agent mengarahkan ke dashboard yang sesuai peran | Pass | Maestro (belum dimulai) |
| TC-MOB-002 | Authentication | Penolakan login pada akun staf agen yang telah dinonaktifkan | Pass | Maestro (belum dimulai) |
| TC-MOB-003 | Authentication | Penanganan rate limiter saat gagal login berulang pada aplikasi mobile | Pass | Maestro (belum dimulai) |
| TC-MOB-004 | Ticket Creation | Pembuatan tiket baru disertai lampiran dokumen PDF dan foto galeri | Fail | Maestro (belum dimulai) |
| TC-MOB-005 | Ticket Creation | Validasi berkas lampiran melebihi batas ukuran maksimal 10MB | Pass | Maestro (belum dimulai) |
| TC-MOB-006 | Ticket Creation | Pembuatan tiket saat jaringan internet terputus (Airplane Mode) | Pass | Maestro (belum dimulai) |
| TC-MOB-007 | Ticket List | Paginasi gulir tak terbatas (Infinite Scroll / Load More) pada daftar tiket | Pass | Maestro (belum dimulai) |
| TC-MOB-008 | Ticket List | Pembaruan data antrean tiket dengan gesture tarik ke bawah (Pull-to-Refresh) | Pass | Maestro (belum dimulai) |
| TC-MOB-009 | Ticket List | Isolasi antrean tiket divisi kerja pada antarmuka staf agen | Pass | Maestro (belum dimulai) |
| TC-MOB-010 | State Machine | Staf agen mengklaim tiket Open divisinya menjadi In Progress | Pass | Maestro (belum dimulai) |
| TC-MOB-011 | State Machine | Staf agen menunda tiket (Pending) setelah mengirim pesan klarifikasi publik | Pass | Maestro (belum dimulai) |
| TC-MOB-012 | State Machine | Penolakan aksi pending jika pesan obrolan publik terakhir dikirim oleh klien | Pass | Maestro (belum dimulai) |
| TC-MOB-013 | State Machine | Staf agen melanjutkan kembali penanganan tiket yang tertunda (Resume) | Pass | Maestro (belum dimulai) |
| TC-MOB-014 | State Machine | Staf agen menyelesaikan penanganan tiket In Progress (Resolve) | Pass | Maestro (belum dimulai) |
| TC-MOB-015 | State Machine | Klien mengajukan banding (Reopen) pada tiket yang telah diselesaikan agen | Pass | Maestro (belum dimulai) |
| TC-MOB-016 | State Machine | Klien menyetujui hasil perbaikan dan menutup tiket secara permanen (Close) | Pass | Maestro (belum dimulai) |
| TC-MOB-017 | Chat | Penguncian formulir chat saat membuka tiket Resolved (Banner Terkunci) | Pass | Maestro (belum dimulai) |
| TC-MOB-018 | Chat | Penguncian permanen ruang obrolan pada tiket berstatus Closed | Pass | Maestro (belum dimulai) |
| TC-MOB-019 | Chat | Pengiriman Catatan Internal oleh Agen dengan visualisasi badge khusus | Blocked | Maestro (belum dimulai) |
| TC-MOB-020 | Chat | Isolasi Catatan Internal agar tidak bocor ke antarmuka klien pelapor | Blocked | Maestro (belum dimulai) |
| TC-MOB-021 | Chat | Tampilan indikator pengetikan real-time (Typing Indicator) SignalR | Pass | Maestro (belum dimulai) |
| TC-MOB-022 | Chat | Pratinjau berkas lampiran PDF langsung di dalam aplikasi Android | Pass | Maestro (belum dimulai) |
| TC-MOB-023 | Division Routing | Pemindahan tiket ke divisi lain melalui Reassign Bottom Sheet | Pass | Maestro (belum dimulai) |
| TC-MOB-024 | Division Routing | Validasi kewajiban pengisian alasan mutasi pada form pemindahan divisi | Pass | Maestro (belum dimulai) |

## E2E Integration — 10 kasus

| Test ID | Modul | Skenario | Status manual | Otomasi |
|---|---|---|---|---|
| TC-E2E-001 |  |  | Blocked | Maestro (belum dimulai) |
| TC-E2E-002 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-003 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-004 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-005 |  |  | Blocked | Maestro (belum dimulai) |
| TC-E2E-006 |  |  | Fail | Maestro (belum dimulai) |
| TC-E2E-007 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-008 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-009 |  |  | Pass | Maestro (belum dimulai) |
| TC-E2E-010 |  |  | Pass | Maestro (belum dimulai) |

## Kontrak yang berbeda dari sheet

| Kasus | Perbedaan | Alasan |
|---|---|---|
| TC-BE-004 | 204 No Content, bukan 200 | Kontrak resmi endpoint; BUG-001 ditutup *Rejected* |
| TC-BE-015 | Balasan Admin pada tiket unassigned menjadi catatan internal | Keputusan Zero-Trust SB4-24; BUG-003 & BUG-013 *Rejected* |
| TC-BE-016 | Tenggat mengikuti kebijakan **prioritas**, bukan matriks kategori | **Keputusan PO 8 Des 2026: SLA ikut prioritas.** BUG-004 ditutup sebagai salah ekspektasi, bukan cacat kode |
| TC-BE-010 | Sudah 403 (sebelumnya 400) | Diperbaiki lewat `ForbiddenException` di `TicketAccessPolicy` |
| TC-FE-013 | Dropdown Open masih menawarkan Resolved/Closed | Backend menolak (TC-BE-005), UI belum sepakat — temuan baru, `test.fail` |

## Temuan saat penyusunan

1. Database tenant baru lahir tanpa `category_division_mappings` → semua tiket jatuh
   ke General Support. TC-BE-016 menyiapkan mapping sendiri agar menguji routing.
2. `reassign` ke divisi yang sama mengembalikan **409**, bukan 200.
3. Token kedaluwarsa masih membuka halaman admin (`exp` tidak divalidasi di klien).
4. Grid `xl:grid-cols-6` pada Analytics baru aktif ≥1280px; di 1024–1279px kartu
   turun ke 3 kolom. Perilaku ini kini terkunci test TC-FE-006.
