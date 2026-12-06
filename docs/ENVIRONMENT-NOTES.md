# Catatan Lingkungan — menjalankan suite di laptop `kratos`

Dokumen ini mencatat kondisi nyata mesin pengembangan dan cara menyiasatinya,
supaya hasil pengujian bisa direproduksi (dan supaya tidak bingung sendiri
tiga bulan lagi).

## 1. NuGet restore gagal di kratos

Gejala:

```
error NU1102: Unable to find package Microsoft.Extensions.Logging with version (>= 10.0.7)
              - Found 187 version(s) in nuget.org [ Nearest version: 10.0.7 ]
error NU1101: Unable to find package Microsoft.Extensions.DependencyInjection. No packages exist with this id in source(s): nuget.org
```

Aneh karena versi yang "nearest" justru memenuhi syarat, dan `curl` ke
`api.nuget.org` mengembalikan 200/206 dari mesin yang sama. Artinya bukan
masalah jaringan murni, melainkan resolusi paket NuGet di mesin itu
(`dotnet nuget locals all --clear` dan source lokal tidak menyelesaikan).

**Siasatan yang dipakai:** build di mesin lain yang NuGet-nya sehat (RexServer),
lalu jalankan binernya di kratos.

```bash
# di kratos
git archive --format=tar.gz -o /tmp/tixdesk-src.tgz HEAD

# pindahkan ke mesin yang bisa restore, lalu
mkdir -p /tmp/tixbuild && tar xzf tixdesk-src.tgz -C /tmp/tixbuild
cd /tmp/tixbuild
dotnet publish TixDesk.Api/TixDesk.Api.csproj -c Debug -o /tmp/tixpublish

# kembalikan ke kratos, salin appsettings milik kratos, lalu
# ./run-backend-local.sh
```

## 2. Binary lama ≠ perilaku source

`TixDesk.Api/bin/Debug/net10.0/TixDesk.Api.dll` di kratos berasal dari 4 Nov,
sedangkan source sudah berubah. Akibatnya test "pesan ditolak saat tiket
Resolved" **gagal (HTTP 201)** pada binary lama, padahal di source aturannya ada
(`TicketMessageService.cs` baris 118–125).

Pelajaran: sebelum menyimpulkan "ini bug", pastikan yang diuji benar-benar
build dari commit yang dimaksud. Setelah publish ulang, test yang sama lulus
dengan HTTP 400 sesuai aturan.

## 3. Startup butuh kredensial integrasi eksternal

Build terbaru memvalidasi konfigurasi saat start:

- `FIREBASE_SERVICE_ACCOUNT_JSON` (wajib, dipakai FirebaseInitializer)
- `QStash:Token`, `QStash:SlaCallbackUrl`, `QStash:CurrentSigningKey`
- `BackblazeB2:KeyId`, `ApplicationKey`, `Endpoint`, `BucketName`

Untuk pengujian API, nilai dummy sudah cukup — ketiga layanan tidak dipanggil
oleh skenario test. `run-backend-local.sh` menyiapkannya otomatis.

## 4. Rate limiter ikut menghukum suite sendiri

AuthPolicy membatasi 5 request autentikasi per menit per IP. Suite yang login
berulang akan kena 429 **pada dirinya sendiri**. Solusi:

- token admin & end-user diambil sekali lewat `global-setup.js`, disimpan di `.auth/tokens.json`
- uji negatif autentikasi (`auth-negative.spec.js`) dan uji rate limit dipisah,
  dijalankan lewat konfigurasi sendiri dengan jeda 60 detik

## 5. Pembuatan tiket menggantung karena QStash

**Gejala:** `AC-10 End User membuat tiket` timeout 60 detik, padahal endpoint lain cepat.

**Sebab:** `QStashService` menetapkan `BaseAddress` hardcoded ke
`https://qstash-eu-central-1.upstash.io`. Saat membuat tiket, backend menjadwalkan
pengingat SLA ke QStash memakai token dummy — panggilan itu menunggu sampai timeout
HttpClient (~100 detik), melewati batas waktu test.

**Siasat:** jalankan backend dengan proxy yang menunjuk port mati, kecualikan host database:

```bash
export HTTP_PROXY=http://127.0.0.1:9
export HTTPS_PROXY=http://127.0.0.1:9
export NO_PROXY=localhost,127.0.0.1,neon.tech,.neon.tech,amazonaws.com,.amazonaws.com
```

Hasil: koneksi ke QStash gagal seketika (fail fast), Neon tetap terhubung.
Durasi AC-10 turun dari timeout 60s menjadi ~10s.

**Perbaikan sebenarnya (usulan ke tim backend):** jadikan BaseAddress QStash
konfigurabel (`QStash:BaseUrl`) atau sediakan flag `QStash:Enabled=false` untuk
lingkungan lokal/CI. Ketergantungan tersembunyi pada layanan eksternal seperti ini
membuat test suite lambat dan rapuh.

## 6. Lebih baik: uji API development yang sudah deploy

Kerumitan build lokal (§1–§5) sebenarnya bisa dihindari. TixDesk punya backend
development di Railway:

```
https://<host-backend-dev>/api
```

Yang terbukti berjalan (5 Des 2026): `14 passed (28.5s)` dijalankan dari mesin mana pun
yang bisa internet — tanpa `dotnet build`, tanpa NuGet, tanpa `/tmp/tixrun`.

```bash
npm run test:dev
```

Kenapa ini lebih baik untuk latihan:

- yang diuji adalah build yang benar-benar berjalan di server (bukan biner basi di laptop)
- seeder `TestingSeeder` aktif di Development, jadi akun uji tersedia
- hasil bisa direproduksi oleh siapa pun, termasuk di CI

**Batasannya:**

- data uji menumpuk di database development (tiket tidak bisa dihapus oleh Admin)
- rate limiter dihitung per IP — menjalankan suite berulang cepat akan kena 429
- **JANGAN pernah** menunjuk `API_BASE_URL` ke production: test membuat data nyata
