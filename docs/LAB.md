# Lab: Belajar Automation Testing dari Nol (learning by doing)

Setiap misi punya format sama: **tujuan → perintah → apa yang harus kamu lihat → kenapa penting**.
Jangan lanjut sebelum misi sebelumnya berhasil. Kalau gagal, baca bagian "kalau gagal".

Semua perintah dijalankan **di laptop kratos**, folder:
`~/Documents/Kuliah_Semester_4/pdbl/development_TixDesk/tixdesk-backend/qa-api`

---

## Misi 0 — Pilih backend mana yang diuji

**Tujuan:** tahu persis aplikasi mana yang sedang diuji. Salah target = hasil tidak bermakna.

Ada tiga pilihan, pakai sesuai kebutuhan:

| Target | Perintah | Catatan |
|---|---|---|
| **Dev Railway** (disarankan) | `npm run test:dev` | Tidak perlu build lokal sama sekali |
| Lokal (`localhost:5213`) | `npm run test:local` | Perlu backend hidup (lihat `ENVIRONMENT-NOTES.md`) |
| URL lain | `API_BASE_URL=https://... /api npx playwright test` | Mis. staging |

Cek cepat target hidup:

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<host-backend-dev>/api/health
```

**Yang harus kamu lihat:** `200`

> **PERINGATAN:** jangan pernah menjalankan suite ini ke **production**. Test membuat tiket
> dan user baru di database sungguhan. Production hanya untuk baca-saja, bukan untuk lab.

**Kenapa penting:** 90% "test gagal" di dunia nyata bukan bug aplikasi, tapi salah target / aplikasi belum jalan.

---

## Misi 1 — Kenali peta medan

**Tujuan:** tahu file mana melakukan apa, sebelum menjalankan apa pun.

```bash
ls -1
ls -1 tests
```

**Yang harus kamu lihat:**

- `playwright.config.js` — pengaturan: baseURL, timeout, config mana yang dipakai
- `global-setup.js` — login sekali, simpan token
- `tests/helpers.js` — pembaca token + header Authorization
- `tests/auth.spec.js` — kontrak auth (positif)
- `tests/ticket-lifecycle.spec.js` — siklus tiket (inti)
- `tests/auth-negative.spec.js` — kasus negatif (opt-in)
- `tests/rate-limit.spec.js` — 429 (opt-in)
- `run-tests.sh` — pembungkus: cek backend → jalankan Playwright

**Kenapa penting:** kamu tidak bisa mempercayai test yang kamu tidak bisa baca.

---

## Misi 2 — Jalankan dan baca hasilnya

**Tujuan:** melihat "hijau" untuk pertama kali dan memahami arti tiap baris.

```bash
./run-tests.sh
```

**Yang harus kamu lihat (kurang-lebih):**

```
[global-setup] token admin & end-user tersimpan (2 request auth terpakai)
Running 14 tests using 1 worker
  ✓  1 tests/auth.spec.js › health check mengembalikan 200 Healthy
  ...
  14 passed (28.8s)
```

**Latihan membaca:**
1. Berapa test yang jalan? Kenapa 14, bukan 17? (petunjuk: 2 negatif + 1 rate-limit dipisah)
2. Di baris mana test membuat tiket? (`AC-10`)
3. Test mana yang membuktikan *state machine* bekerja? (`AC-12`, `AC-13`)

**Kenapa penting:** laporan test adalah alat komunikasi ke developer. Kalau kamu tidak bisa membacanya, kamu hanya menekan tombol.

---

## Misi 3 — Lihat bukti, bukan cuma tulisan "passed"

**Tujuan:** tahu bagaimana kegagalan direkam.

```bash
npm run report
```

Browser terbuka berisi daftar test. Klik satu test → panel kanan menampilkan langkah (steps) dan request/response.

Lalu **sengaja bikin gagal** (ini latihan paling penting):

```bash
# ubah satu ekspektasi menjadi salah
sed -i 's/toBe(400)/toBe(418)/' tests/ticket-lifecycle.spec.js
./run-tests.sh
```

**Yang harus kamu lihat:** 1 failed, dengan pesan `Expected: 418, Received: 400`, plus trace.

Kembalikan:

```bash
sed -i 's/toBe(418)/toBe(400)/' tests/ticket-lifecycle.spec.js
./run-tests.sh    # harus hijau lagi
```

**Kenapa penting:** kamu harus bisa membedakan "test gagal karena aplikasi salah" vs "test gagal karena test-nya salah". Latihan ini melatih keduanya.

---

## Misi 4 — Baca satu test sampai paham

**Tujuan:** bisa menjelaskan satu test baris per baris kepada orang lain.

Buka `tests/auth.spec.js`, lihat test `TC-BE-008` (token rusak ditolak).

Struktur yang harus kamu kenali:
1. **Arrange** — menyiapkan request + header Authorization palsu
2. **Act** — `request.get(...)`
3. **Assert** — `expect(res.status()).toBe(401)`

**Tugasmu:** jelaskan dengan kata sendiri, kenapa test ini penting untuk keamanan.

**Kenapa penting:** di interview, "saya pernah pakai Playwright" tidak bernilai. "Saya menguji bahwa endpoint menolak token rusak dengan 401" bernilai.

---

## Misi 5 — Tulis satu test sendiri

**Tujuan:** pertama kali kamu menambah cakupan, bukan hanya menjalankan.

Buka `tests/auth.spec.js`, tambahkan di akhir:

```js
test('TC-BE-009 email tidak terdaftar → 401 atau 404', async ({ request }) => {
  const res = await request.post(`${API}/Auth/login`, {
    data: { email: `tidak-ada-${Date.now()}@example.com`, password: 'SalahBanget123!' },
  });
  expect([401, 404]).toContain(res.status());
});
```

Jalankan hanya file itu:

```bash
npx playwright test auth.spec.js
```

**Pertanyaan yang harus kamu jawab sendiri:** kenapa ekspektasinya `[401, 404]` dan bukan satu angka? (petunjuk: kontrak yang dijanjikan vs implementasi; amati respons aslinya lalu persempit)

Setelah yakin, persempit jadi satu status yang benar-benar terjadi. Itu namanya memperketat kontrak.

**Kenapa penting:** menulis test = menerjemahkan requirement menjadi pemeriksaan yang bisa diulang mesin.

---

## Misi 6 — Uji rate limiter (opt-in)

**Tujuan:** melihat 429 dengan mata sendiri.

```bash
npm run test:rate-limit
```

**Yang harus kamu lihat:** `1 passed` setelah ~60 detik tunggu.

**Pertanyaan:** kenapa test ini dipisah dan diberi jeda 60 detik? (petunjuk: AuthPolicy 5 request/menit/IP)

---

## Misi 7 — Baca satu kegagalan "palsu" yang pernah terjadi

**Tujuan:** belajar dari kesalahan nyata, bukan dari teori.

Baca `docs/ENVIRONMENT-NOTES.md` bagian **§2 binary lama ≠ perilaku source**.

**Tugasmu:** ceritakan ulang dengan kata sendiri: apa gejalanya, kenapa sempat dituduh bug, dan apa yang membuktikan sebaliknya.

---

## Misi 8 — Jadikan portofolio

**Tujuan:** hasil kerja ini bisa ditunjukkan, bukan cuma ada di laptop.

1. Buat repo GitHub baru (misal `tixdesk-qa-automation`), lalu push folder `qa-api`
2. Tambahkan bagian di `README.md`:
   - hasil terakhir (jumlah test passed)
   - satu paragraf metode (diagram alur: login → token → create → claim → resolve → reopen)
   - batasan jujur (data uji menumpuk di DB dev, belum ada teardown)
3. Ambil satu screenshot laporan HTML sebagai bukti
4. Masukkan tautannya ke portofolio PDF dan CV

**Kenapa penting:** seleksi SEVIMA dimulai dari **portofolio automation**, bukan CV.

---

## Aturan main selama lab

1. **Baca error, jangan panik.** Error Playwright selalu menyebut file, baris, dan ekspektasi vs realita.
2. **Satu perubahan, satu run.** Jangan ubah 5 hal lalu bingung mana yang berpengaruh.
3. **Kalau hijau terus, curigai test-nya.** Test yang tidak pernah gagal sering berarti tidak memeriksa apa pun.
4. **Catat temuan.** Setiap keanehan masuk ke `docs/`, bukan ke kepala.
