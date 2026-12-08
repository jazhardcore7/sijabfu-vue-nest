# Laporan Tahap 1: Revamp UI Pegawai

8 Desember 2026, branch `revamp-pegawai-tahap-1`, commit `1c09f70` (belum di-push).

Tahap 1 dari revamp UI semua role. Cakupannya role `pegawai`, fitur baru **Pelaporan Angka Kredit**, dan data dummy untuk semua role. Halaman milik Admin Satker, Tim JF, dan Super Admin tidak diubah, kecuali tampilan layout bersama.

## Ringkasan

| Pemeriksaan | Hasil |
|---|---|
| `npm run lint` (ESLint, type check, Prettier) | Lulus |
| `npm run build` (backend dan frontend) | Lulus |
| Test backend (Jest, Supertest) | 523 dari 523 lulus (sebelumnya 511; +12 test) |
| Test frontend (Vitest) | 154 dari 154 lulus (sebelumnya 145; +9 test) |
| `npm run db:setup` dari database kosong | Bersih: 80 akun, 18 usulan. Dijalankan dua kali tanpa data ganda |
| Cek di browser (Pegawai Pusat, Pegawai Daerah, 3 role lain) | Semua skenario sesuai, lihat bagian "Verifikasi di browser" |
| Lebar 375px dan 1440px, mode terang dan gelap | Tidak ada scroll horizontal di 8 halaman Pegawai |

Total perubahan: 35 file, +3.633 / −391 baris.

## Yang dikerjakan

### 1. Layout bersama (dipakai semua role)

- Sidebar putih: logo BPS, "SIGMA JF / BPS Republik Indonesia", tombol "Kembali ke Beranda", label "MENU UTAMA", item aktif berlatar biru muda dengan garis kiri biru, footer "Tim Pembinaan JF BPS RI · © 2026 BPS RI".
- Header: breadcrumb, chip tanggal-jam, lonceng notifikasi, toggle tema, chip user dengan avatar, nama, dan badge role.
- Kartu memakai radius besar (token baru `--r-xl: 16px`). Token sidebar baru: `--c-sidebar-active-text`, `--c-sidebar-border`, `--c-sidebar-hover`, masing-masing dengan nilai terang dan gelap. Mode gelap tetap memakai token `[data-theme="dark"]` yang sudah ada.
- Menu dan perilaku role lain tidak berubah.

### 2. Dashboard Pegawai

| Bagian | Isi |
|---|---|
| Sapaan | "SELAMAT DATANG", nama, "jabatan · unit kerja"; link "Lacak Status"; tombol "+ Ajukan Usulan" hanya untuk Pegawai Pusat |
| Posisi Usulan Saya | Jenis usulan, badge status, stepper 4 tahap (Verifikasi, Disetujui, Ditetapkan, Selesai), catatan, "Langkah berikutnya", link "Lihat Detail Usulan". Perbaikan tampil sebagai kondisi di tahap Verifikasi |
| Empty state | Pusat: ajakan mengajukan usulan. Daerah dan tanpa satker: "Usulan Anda diajukan oleh Admin Satuan Kerja." |
| Angka Kredit Saya | Nilai, badge "Sinkron dari Harmonis", "Terakhir diperbarui" |
| Aktivitas Terakhir | 5 log status terakhir dari usulan milik pegawai, dengan tanggal, jam, dan catatan. Kiriman Admin Satker ditulis "Usulan dikirim oleh Admin Satuan Kerja" |
| Banner | "Laporan angka kredit tahun 2026 belum dikirim." dengan link "Lapor Sekarang" |

Hero, empat angka statis, lima kartu layanan, progress bar persentase, dan daftar 5 notifikasi dihapus sesuai mockup (disetujui sebagai K1). Notifikasi tetap ada di lonceng. FR-DASH-3 di PRD sudah diperbarui.

![Dashboard Pegawai Pusat](img/tahap-1-dashboard-pusat.jpg)

![Dashboard Pegawai Daerah provinsi 32](img/tahap-1-dashboard-daerah.jpg)

### 3. Halaman Pegawai lain

Pengajuan Usulan, Pelacakan Status, Regulasi, Tim Kerja dan profilnya, Chat Box, dan Alur Layanan mendapat gaya yang sama: kartu putih radius besar, tanpa garis aksen tebal di kiri. Alur, field, validasi, endpoint, dan perilaku tidak berubah.

Regulasi, Tim Kerja, Chat Box, Alur Layanan, `UsulanForm`, dan `UsulanTracker` juga dipakai role lain. Perubahan gayanya ikut terlihat di sana (disetujui sebagai K4).

CSS blok dashboard lama yang tidak dipakai lagi dihapus (26 baris). Kelas `hero-*` yang masih dipakai dashboard staf tetap ada.

### 4. Fitur baru: Pelaporan Angka Kredit

Untuk semua Pegawai, Pusat maupun Daerah. Menu "Pelaporan Angka Kredit" ada setelah Pelacakan Status, di route `/pelaporan-angka-kredit`.

**Adapter Harmonis** (`backend/src/harmonis/`), dengan pola yang sama seperti `simpeg/`:
- `HarmonisClient`: interface `angkaKreditByNip(nip)`.
- `FakeHarmonisClient`: nilai tetap per NIP untuk pegawai seed.
- `HarmonisService`: memeriksa `HARMONIS_DRIVER` lewat `assertFakeDriver`. Sinkron yang gagal atau NIP yang tidak dikenal menjadi peringatan, dan nilai yang tersimpan tetap dipakai.

**Model data** (migrasi `20261208050013_angka_kredit`):

| Model | Field | Aturan |
|---|---|---|
| `AngkaKredit` | `userId` (unik), `nilai`, `syncedAt` | Satu baris per pegawai |
| `LaporanAngkaKredit` | `userId`, `tahun`, `angkaKredit`, `buktiPath`, `buktiName`, `buktiSize`, `catatan`, `status` (default `terkirim`), `submittedAt` | Unik per `userId` + `tahun`; indeks `tahun` |

**Endpoint** (hanya role `pegawai`; tidak ada yang menerima id user, jadi pegawai hanya bisa mengakses data sendiri):

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/angka-kredit` | Angka kredit dan waktu sinkron, tahun berjalan (WIB), laporan tahun ini, riwayat, batas ukuran |
| POST | `/api/angka-kredit/sinkron` | Sinkron ulang dari Harmonis |
| POST | `/api/angka-kredit/laporan` | Kirim laporan tahun berjalan: `bukti` (PDF, maks 5 MB) dan `catatan` (opsional, maks 1.000 karakter). Satu kali per tahun |
| GET | `/api/angka-kredit/laporan/:tahun/bukti` | PDF bukti milik sendiri, `?mode=preview` atau unduh |

Upload memakai `PdfUploadInterceptor`, `FileStorage` (folder privat `angka-kredit/`), dan `UploadThrottlerGuard` yang sudah ada. Kalau penyimpanan ke database gagal, file yang sudah ditulis dihapus lagi.

`GET /api/dashboard` untuk pegawai mendapat field `identitas`, `usulan.diajukanSendiri`, `aktivitas`, `angkaKredit`, dan `laporan`. Field `notifications` dihapus dari bentuk respons pegawai.

**Halaman:** kartu angka kredit dengan tombol "Sinkron Ulang dari Harmonis", kartu "Laporan Tahun 2026" (form, atau status "Terkirim" dengan Preview dan Unduh bukti), dan tabel "Riwayat Laporan".

### 5. Data dummy

Ditambahkan lewat `backend/prisma/seed.ts` dan `seed-data.ts`. 9 akun demo lama tetap ada dengan NIP, role, satker, dan nama yang sama, dan dihitung dalam 20 per role. 71 akun baru disimpan di `DUMMY_ACCOUNTS`, tidak di fake directory (disetujui sebagai K3).

| Role | Jumlah | Sebaran |
|---|---|---|
| pegawai | 20 | 8 Pusat, 11 Daerah, 1 tanpa satker |
| admin_satker | 20 | Satu per provinsi: 11, 12, 13, 14, 16, 18, 31, 32, 33, 34, 35, 36, 51, 52, 61, 64, 71, 73, 81, 94 |
| tim_jf | 20 | Pusat; bidang, jabatan, dan kontak terisi |
| super_admin | 20 | Pusat (`0000`) |

Pegawai Daerah ada di satker 3200, 3273, 3300 (akun demo), 3204, 3374, 3500, 3578, 3471, 5171, 7300, dan 1271. Semua provinsinya punya Admin Satker.

| Status usulan | Jumlah | Catatan |
|---|---|---|
| Draf | 2 | 1 Pusat, 1 draf Admin Satker (tidak terlihat oleh pegawai) |
| Verifikasi | 5 | Termasuk Budi, dan Andi (kirim → TMS → kirim ulang) |
| Perbaikan | 3 | Berkas yang perlu diperbaiki ditandai |
| Disetujui | 3 | |
| Ditetapkan | 2 | Dengan surat usulan |
| Selesai | 3 | Dengan sertifikat dan hasil UKOM |

- 18 usulan untuk 17 pegawai. Yusuf punya satu usulan selesai dan satu usulan baru berstatus perbaikan. Siti, satu pegawai provinsi 73, dan pegawai tanpa satker tidak punya usulan, untuk demo empty state.
- Riwayat status mengikuti transisi state machine dan urut waktu. `submittedBy` adalah pegawai sendiri untuk Pusat, dan Admin Satker provinsinya untuk Daerah.
- 372 notifikasi dibuat dengan `NotificationDispatcher` yang sudah ada, dengan waktu sesuai langkahnya.
- Angka kredit untuk 18 pegawai. Laporan 2025 untuk 15 pegawai, laporan 2026 untuk 10 pegawai (Andi belum, sehingga banner tampil).
- Semua berkas memakai placeholder PDF dengan path tetap.
- Seed deterministik dan idempotent. Satu-satunya nilai acak adalah hash password, yang dibuat sekali per run untuk semua akun baru.
- Semua 80 akun bisa login lewat SSO simulasi dan ikut ditangani `npm run seed:accounts`.

## Pengujian

### Test baru

| File | Yang diuji |
|---|---|
| `backend/test/angka-kredit.spec.ts` (6) | Sinkron dari fake Harmonis; NIP tidak dikenal, Harmonis gagal, dan driver salah; kirim laporan sekali per tahun untuk Pusat dan Daerah dengan file privat; validasi bukti dan catatan; hanya data sendiri, dan 403 untuk role lain |
| `backend/test/dashboard.spec.ts` (+3) | Identitas, angka kredit, dan status laporan tahun ini; Aktivitas dari log status; usulan Daerah yang dikirim Admin Satker |
| `backend/test/seed.spec.ts` (+4) | 9 akun demo tetap; NIP dan email unik, format NIP, satker valid; sebaran role dan provinsi; 18 usulan, riwayat status sah dan urut waktu, satu usulan aktif per pegawai; angka kredit dan laporan |
| `backend/test/roles.spec.ts` | 4 route baru masuk route matrix |
| `frontend/src/pages/dashboard-pages.spec.ts` (+2) | Kartu-kartu dashboard baru; perbaikan di tahap Verifikasi; "Ajukan Usulan" hanya untuk Pusat; banner hilang setelah lapor |
| `frontend/src/pages/angka-kredit-pages.spec.ts` (7) | Tampilan untuk Pusat dan Daerah; sinkron berhasil dan peringatan; kirim laporan dengan PDF; error field dari server; belum sinkron; bukan halaman role lain |
| `frontend/src/layouts/layout.spec.ts` | Menu Pegawai ditambah "Pelaporan Angka Kredit"; menu Admin Satker tidak berubah |

### Perubahan angka dan assertion pada test lama

| Test | Sebelum | Sesudah | Alasan |
|---|---|---|---|
| `seed.spec`: jumlah akun | 9 | 80 | 20 per role |
| `seed.spec`: akun per role | [6, 1, 1, 1] | [20, 20, 20, 20] | 20 per role |
| `seed.spec`: jumlah usulan | 1 | 18 | Usulan di semua tahap |
| `seed.spec`: `seed:accounts` | 9 baris | 80 baris | Akun dummy ikut ditangani |
| `seed.spec`: `FAKE_DIRECTORY` | 10 | 10 | Tidak berubah |
| `seed.spec`: timeout | 30 dtk | 60 dtk (seed), 180 dtk (`seed:accounts`) | 80 hash dan 80 verifikasi argon2 |
| `dashboard.spec`: bentuk respons pegawai | `{type, usulan, notifications}` | Field baru | Test 5 notifikasi diganti test Aktivitas (K1) |
| `dashboard-pages.spec`: blok lama | Hero, 4 angka, 5 kartu layanan, progress bar, notifikasi | Dihapus | Diganti assertion kartu-kartu baru (K1) |

## Verifikasi di browser

Database lokal `backend/dev.db` sudah dimigrasi dan diisi seed baru. Database itu hanya berisi data seed, jadi hanya ada penambahan.

| Skenario | Hasil |
|---|---|
| Andi (Pegawai Pusat), dashboard 1440px | Mirip mockup: Verifikasi, angka kredit 62,5, 3 aktivitas dengan jam, banner laporan |
| Andi, mode gelap dan lebar 375px | Tampil benar, tanpa scroll horizontal |
| Andi, Pelaporan Angka Kredit | "Sinkron Ulang dari Harmonis" berhasil dan "Terakhir diperbarui" ikut berubah; bukti 2025 terbuka sebagai `application/pdf` |
| Pegawai Daerah provinsi 32 | Tidak ada menu Pengajuan dan tombol "Ajukan Usulan"; `/pengajuan` berakhir di 403 dengan alasan dari server |
| Admin Satker provinsi 32 | Menu sama seperti sebelumnya; Pengajuan berisi 3 usulan (draf, perbaikan, disetujui) |
| Tim JF | Login berhasil; Verifikasi berisi 16 usulan |
| Super Admin | Login berhasil; Daftar User berisi 80 akun, Monitoring 16 usulan |
| 8 halaman Pegawai di 375px | Tidak ada scroll horizontal |

Unggah bukti PDF lewat file picker tidak dicoba di browser karena tidak bisa diotomasi di sana. Alur itu ditutup oleh test backend dan frontend.

## Keputusan yang disetujui

| Kode | Keputusan |
|---|---|
| K1 | Blok dashboard lama yang diwajibkan PRD dan test dihapus sesuai mockup; FR-DASH-3 dan test diperbarui |
| K2 | Model `AngkaKredit` dan `LaporanAngkaKredit` beserta migrasinya |
| K3 | Akun dummy di `seed-data.ts`, `FAKE_DIRECTORY` tetap 10 orang |
| K4 | Gaya baru pada halaman dan komponen bersama ikut terlihat di role lain |

Tidak ada dependency baru, dan tidak ada file atau test yang dihapus.

## Catatan untuk tahap berikutnya

- **Review laporan angka kredit oleh staf belum dibuat.** Kolom `status` sudah ada (default `terkirim`). Tahap staf perlu menambah status review, endpoint, halaman, dan kemungkinan pegawai mengganti bukti sebelum direview.
- **Harmonis hanya punya driver `fake`.** Pesan untuk production dari `assertFakeDriver` masih menyebut "SSO/SIMPEG".
- **Akun dummy tidak ada di fake directory.** Tombol "Sinkron SIMPEG" untuk akun itu memberi peringatan "NIP tidak ditemukan", dan Sinkronisasi SSO Super Admin tidak menyentuhnya.
- **Data dummy memakai tahun tetap 2026.** Mulai 2027, banner laporan akan tampil untuk semua pegawai sampai mereka melapor.
- **Kelas CSS `hero-*`** masih dipakai dashboard staf dan bisa dibersihkan saat dashboard staf direvamp.
- **Format NIP:** NIP demo `200003032024013003` memakai digit jenis kelamin `3`. Test format NIP mengecualikan 9 akun demo karena NIP-nya tidak boleh diubah.
- Tahap berikutnya: Tim Pembinaan JF Pusat, Admin Provinsi (`admin_satker`), dan Super Admin.

## Daftar file

**Backend baru:** `src/harmonis/` (4 file), `src/angka-kredit/` (4 file), `prisma/migrations/20261208050013_angka_kredit/migration.sql`, `test/angka-kredit.spec.ts`.

**Backend diubah:** `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/seed-data.ts`, `scripts/seed-accounts.ts`, `src/app.module.ts`, `src/common/domain.ts`, `src/dashboard/dashboard.service.ts`, `.env.example`, `test/dashboard.spec.ts`, `test/roles.spec.ts`, `test/seed.spec.ts`.

**Frontend baru:** `src/api/angka-kredit.ts`, `src/pages/AngkaKreditPage.vue`, `src/pages/angka-kredit-pages.spec.ts`.

**Frontend diubah:** `src/assets/sijabfu.css`, `src/layouts/AppLayout.vue`, `src/layouts/menus.ts`, `src/router/index.ts`, `src/components/DashboardPegawai.vue`, `src/components/icons.ts`, `src/api/dashboard.ts`, `src/layouts/layout.spec.ts`, `src/pages/dashboard-pages.spec.ts`.

**Dokumen:** `docs/PRD.md` (3.2, 3.3, FR-DASH-3, 6.3) dan `README.md`.
