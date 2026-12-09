# 🏛️ SIJABFU — SIGMA JF BPS RI (Vue + NestJS)

Portal Layanan Terpadu Pembinaan Jabatan Fungsional (Statistisi, Pranata Komputer, dan Fungsional lainnya) di lingkungan **Badan Pusat Statistik Republik Indonesia (BPS RI)**.

Proyek ini adalah pembangunan ulang SIJABFU dengan **Vue 3** dan **NestJS** (TypeScript), dengan fitur, label, dan tampilan yang sama seperti versi Laravel. Ini adalah **prototipe untuk demo**: berjalan lokal, belum di-deploy, dan tidak memuat data produksi.

**Status:** semua fase PRD (0 sampai 10) sudah dibangun.

---

## 🧰 Tech Stack

| Bagian       | Teknologi                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| **Backend**  | NestJS 11 (Express), Prisma 7 dengan SQLite (`better-sqlite3`), sesi `express-session`, argon2, multer, helmet |
| **Frontend** | Vue 3, Vue Router 4, Pinia, Vite                                                                               |
| **Test**     | Jest + Supertest (backend), Vitest + Vue Test Utils + jsdom (frontend)                                         |
| **Tooling**  | TypeScript 5.9, ESLint, Prettier, npm workspaces (`backend`, `frontend`)                                       |

Versi lengkap ada di bagian [Versi Dependensi](#-versi-dependensi).

---

## 👥 Role dan Menu

Role disimpan di kolom `User.role` dan semua aturan akses diperiksa di server (guard NestJS). Router Vue hanya menyembunyikan halaman yang tidak berguna bagi role tersebut.

| Role                            | Kunci          | Menu                                                                                                 |
| ------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| **Pegawai**                     | `pegawai`      | Dashboard, Pengajuan Usulan, Pelacakan Status, Pelaporan Angka Kredit, Regulasi, Tim Kerja, Chat Box |
| **Admin Satuan Kerja Provinsi** | `admin_satker` | Dashboard, Pengajuan Usulan, Pelacakan Status, Pelaporan Angka Kredit, Regulasi, Chat Box            |
| **Tim Pembinaan JF**            | `tim_jf`       | Dashboard, Monitoring Progress UKOM, Pelaporan Angka Kredit, Tabulasi, Regulasi, Chat Box            |
| **Super Admin**                 | `super_admin`  | Dashboard, Monitoring Progress UKOM, Tabulasi, Regulasi, Daftar User                                 |
| **Pimpinan**                    | `pimpinan`     | Dashboard, Monitoring Progress UKOM, Tabulasi, Regulasi (hanya baca)                                 |

- Menu **Pengajuan Usulan** untuk Pegawai hanya muncul bila pegawai boleh mengajukan (Pegawai Pusat).
- **Admin Satker** bukan staf. Ia mengajukan usulan atas nama pegawai Daerah di provinsinya sendiri.
- Tim JF membuka **Verifikasi** dari dashboard (kartu Perlu Perhatian) dan dari Monitoring, tanpa item menu. Di header, badge Tim JF bertuliskan "Admin JF".
- Admin Satker (di header: "Admin Provinsi") melihat dashboard seluruh provinsinya dan laporan angka kredit pegawai provinsinya (hanya baca). Edit dan kirim ulang usulan tetap hanya untuk usulan yang ia ajukan sendiri.
- Super Admin memakai dashboard yang sama dengan Tim JF, ditambah tombol "Tambah Admin Provinsi". Verifikasi dibuka dari dashboard dan Monitoring. Server juga mengizinkan Super Admin membuka Messenger dan review Pelaporan Angka Kredit, tanpa item menu.
- **Pimpinan** bukan staf dan hanya membaca: dashboard tanpa link ke Verifikasi, Monitoring tanpa aksi, Tabulasi dengan Ekspor CSV, dan halaman Regulasi.

Semua halaman memakai satu layout dengan navbar, notifikasi, profil dengan tingkatan user, logout, dan tema dark/light. Menu chat menampilkan jumlah pesan belum dibaca.

## 🔄 Alur Usulan

Status disimpan di `Usulan.statusKey` (`null` = draf) dan hanya berubah lewat satu state machine ([usulan-state-machine.ts](backend/src/usulan/usulan-state-machine.ts)). Setiap perubahan berjalan dalam satu transaksi dan dicatat di `UsulanStatusLog`.

```
(kirim) → verifikasi ──MS──→ disetujui ──surat usulan──→ ditetapkan ──sertifikat UKOM──→ selesai
               │  ↑
              TMS └── kirim ulang
               ↓
           perbaikan
```

Super Admin dapat mengembalikan status ke tahap sebelumnya (rollback) dengan alasan wajib. Transisi yang tidak diizinkan ditolak dengan **422**, dan aktor yang salah mendapat **403**.

## 🧩 Modul

- **Pengajuan Usulan** (`/pengajuan`): daftar usulan milik sendiri dan **Ajukan Usulan Baru** (`/pengajuan/baru`, lalu `/pengajuan/:id`): sinkron data SIMPEG/SIASN, entri data, upload 8 berkas persyaratan (PDF, maks 5 MB), kirim / kirim ulang. Pegawai Pusat dan Admin Provinsi boleh mengajukan lebih dari satu usulan sekaligus untuk satu pegawai, asalkan tidak ada dua usulan yang belum selesai dengan jabatan fungsional **dan** jenis usulan yang sama.
- **Pengajuan oleh Admin Satker** (`/satker/pengajuan`, `/satker/pelacakan`): pilih pegawai dalam provinsi, buat, perbaiki, dan kirim ulang usulan, lalu pantau usulan yang diajukan sendiri.
- **Pelacakan Status** (`/pelacakan-status`): daftar semua usulan terkirim, termasuk yang diajukan Admin Provinsi, lalu per usulan (`/pelacakan-status/:id`): tracker, riwayat status, hasil MS/TMS, preview dan unduh surat usulan serta sertifikat UKOM.
- **Pelaporan Angka Kredit** (`/pelaporan-angka-kredit`): angka kredit dari Harmonis (driver `fake`, `HARMONIS_DRIVER`), sinkron ulang, kirim laporan tahunan dengan bukti PDF, status review, kirim ulang laporan yang perlu perbaikan, dan riwayat per tahun. Untuk semua Pegawai, hanya data milik sendiri.
- **Review Pelaporan Angka Kredit** (`/laporan-angka-kredit`): laporan semua pegawai dengan filter tahun, status, satker, provinsi, dan nama/NIP; review Diterima atau Perlu Perbaikan (catatan wajib). Untuk Tim JF dan Super Admin.
- **Tabulasi** (`/tabulasi`): rekap usulan per satker dan status, dikelompokkan per provinsi, dengan filter JF dan tahun serta Ekspor CSV. Untuk Tim JF dan Super Admin.
- **Verifikasi Berkas** (`/verifikasi`): daftar pegawai, berkas, pemeriksaan per berkas, keputusan MS/TMS.
- **Monitoring Progress UKOM** (`/monitoring`): progres per pegawai, upload surat usulan dan sertifikat, rollback (Super Admin).
- **Regulasi** (`/regulasi`, kelola di `/admin/regulasi`): daftar per kategori, pencarian, preview dan unduh; upload, edit, hapus untuk Tim JF dan Super Admin.
- **Tim Kerja** (`/tim-kerja`) dan **Chat Box / Messenger** (`/chat`, `/messenger`): profil Tim Pembinaan JF dan chat dua arah (polling 5 detik).
- **Daftar User** (`/admin/users`) dengan **Tambah User**: khusus Super Admin. Login SSO tidak pernah membuat akun, jadi Tambah User adalah satu-satunya cara mendaftarkan user baru. Akun baru masuk lewat SSO dengan NIP-nya.
- **Dashboard** (`/dashboard`): grafik per role dan notifikasi.

File usulan dan regulasi disimpan di `backend/storage/private` dengan nama acak, dan hanya dilayani lewat route yang diotorisasi: `GET /api/files/:type/:id` (berkas usulan, setelah memeriksa siapa yang meminta) dan `GET /api/regulasi/:id/file` (regulasi, untuk setiap user yang sudah login).

---

## 🔐 Login dan Akun Demo

- **Login SSO** melalui adapter `SsoProvider` ([sso-provider.ts](backend/src/sso/sso-provider.ts)). Saat ini hanya tersedia driver **`fake`**: halaman simulasi lokal tempat NIP diketik. Driver fake **ditolak saat `NODE_ENV=production`**. Driver SSO asli menunggu detail protokol dan endpoint.
- **Login NIP/password** aktif bila `AUTH_LOCAL_ENABLED=true` (default: aktif kecuali `NODE_ENV=production`).
- **Akun demo** dibuat oleh `npm run db:setup`: 100 akun, 20 per role. Masuklah lewat tombol **LOGIN SSO** dan ketik NIP akun yang ada di [backend/prisma/seed-data.ts](backend/prisma/seed-data.ts) (`DEMO_ACCOUNTS` dengan namanya di [backend/src/sso/fake-directory.ts](backend/src/sso/fake-directory.ts)) dan [backend/src/sso/dummy-accounts.ts](backend/src/sso/dummy-accounts.ts) (`DUMMY_ACCOUNTS`). Semua akun ada di direktori fake SSO dan SIMPEG. Semua data fiktif.
- Untuk login NIP/password, jalankan `npm run seed:accounts`. Perintah ini membuat password acak baru dan menuliskannya ke `docs/AKUN_UJI.md` (diabaikan oleh git). Kedua perintah seed ditolak saat `NODE_ENV=production`.

## ⚙️ Variabel Environment

File `backend/.env` dibuat otomatis oleh `npm run db:setup`. Penjelasan lengkap ada di [backend/.env.example](backend/.env.example).

| Variabel             | Default                  | Keterangan                                     |
| -------------------- | ------------------------ | ---------------------------------------------- |
| `DATABASE_URL`       | `file:./dev.db`          | File SQLite, relatif terhadap folder `backend` |
| `SESSION_SECRET`     | acak (dibuat saat setup) | Wajib diisi                                    |
| `SSO_DRIVER`         | `fake`                   | Driver SSO. Hanya `fake` yang tersedia         |
| `SIMPEG_DRIVER`      | `fake`                   | Driver SIMPEG/SIASN untuk sinkron data         |
| `AUTH_LOCAL_ENABLED` | aktif kecuali production | Login NIP/password                             |

---

## 🛠️ Persyaratan Sistem & Instalasi

- **Node.js** >= 22.14.0 dan **npm** 11.5.2
- Windows 11 (dikembangkan dengan PowerShell)

### Langkah Menjalankan:

```powershell
# 1. Masuk ke folder proyek
cd sijabfu-vue-nest

# 2. Install dependensi (backend dan frontend sekaligus)
npm install

# 3. Buat backend/.env, jalankan migrasi, dan isi data demo
npm run db:setup

# 4. Jalankan API dan aplikasi Vue
npm run dev
```

Akses aplikasi melalui browser: 👉 **http://127.0.0.1:5173**

API berjalan di http://127.0.0.1:3000/api. Aplikasi menjangkaunya lewat proxy Vite di `/api`.

`npm run db:setup` aman dijalankan ulang: baris dan password yang sudah ada tetap. Untuk mulai dari awal, hentikan aplikasi, hapus `backend/dev.db` dan `backend/storage`, lalu jalankan lagi.

Bila `npm install` gagal dengan `ECONNRESET`, unduh lewat satu koneksi dan pakai ulang cache:

```powershell
npm install --maxsockets=1 --prefer-offline
```

### Perintah (dari folder root)

| Perintah                | Fungsi                                                            |
| ----------------------- | ----------------------------------------------------------------- |
| `npm run dev`           | Menjalankan API dan aplikasi Vue, keduanya dengan reload otomatis |
| `npm run build`         | Type-check dan build keduanya                                     |
| `npm run lint`          | ESLint, type-check, dan pemeriksaan Prettier                      |
| `npm run format`        | Merapikan kode dengan Prettier                                    |
| `npm test`              | Jest dan Supertest (backend), Vitest (frontend)                   |
| `npm run db:setup`      | Membuat `backend/.env`, migrasi, dan seed database SQLite lokal   |
| `npm run db:migrate`    | Generate Prisma client dan menjalankan migrasi                    |
| `npm run seed:accounts` | Password acak baru untuk akun demo, ditulis ke `docs/AKUN_UJI.md` |

### Catatan Pengembangan

- [backend/test/roles.spec.ts](backend/test/roles.spec.ts) memuat matriks role per route dan gagal bila ada route API yang belum tercantum di dalamnya.
- Test backend memakai file SQLite dan folder upload sementara sendiri, tidak pernah `backend/dev.db`.
- Setelah mengubah `schema.prisma`, jalankan `npx prisma migrate dev` lalu `npx prisma generate` di folder `backend`. Prisma 7 tidak lagi membuat client secara otomatis.
- SQLite berjalan di satu koneksi, jadi query lain menunggu selama `$transaction` terbuka ([sqlite-adapter.ts](backend/src/prisma/sqlite-adapter.ts)). Di dalam transaksi gunakan hanya `tx`; query lewat client utama akan menunggu sampai transaksi timeout.
- `UsulanFormService`, `MonitoringController`, dan `RegulasiService` menulis file baru sebelum perubahan database, menghapusnya bila gagal, dan menghapus file yang diganti setelah commit. Regulasi yang dihapus tetap menyimpan barisnya (`deletedAt`) dan filenya, tetapi tidak ada route yang mengembalikannya.

---

## 📁 Struktur Direktori Penting

```
sijabfu-vue-nest/
├── backend/                     # API NestJS
│   ├── prisma/                  # schema.prisma, migrasi, seed dan data demo
│   ├── scripts/                 # Pembuatan .env dan seed akun
│   ├── src/
│   │   ├── auth/                # Login, sesi (disimpan di Prisma), guard role
│   │   ├── usulan/              # Pengajuan, Pelacakan, Verifikasi, Monitoring, Admin Satker, state machine
│   │   ├── files/               # Penyimpanan privat dan unduhan berkas yang diotorisasi
│   │   ├── regulasi/            # Regulasi dan pengelolaannya
│   │   ├── chat/                # Chat Box dan Messenger
│   │   ├── notifications/       # Notifikasi in-app
│   │   ├── dashboard/           # Data dashboard per role
│   │   ├── users/               # Daftar User dan Tambah User
│   │   ├── sso/ dan simpeg/     # Adapter dan driver fake
│   │   ├── tim-kerja/           # Profil Tim Pembinaan JF
│   │   ├── common/              # Domain, validasi, error, paginasi
│   │   └── prisma/              # Prisma client dan adapter SQLite
│   └── test/                    # Test API (Jest + Supertest), termasuk matriks role
└── frontend/                    # Aplikasi Vue 3
    └── src/
        ├── api/                 # Klien HTTP per modul, polling
        ├── layouts/             # Layout bersama dan menu per role
        ├── pages/               # Halaman per modul
        ├── router/              # Route dan meta role
        └── stores/              # Pinia: auth, chat, notifikasi, flash
```

---

## 🔒 Versi Dependensi

Dependensi langsung dikunci ke versi pasti, semuanya rilis stabil yang mendukung Node 22.14.0.

| Bagian   | Paket                                                                                                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | NestJS 11.2.12 (CLI 11.0.24), Prisma 7.10.1 dengan `@prisma/adapter-better-sqlite3` 7.10.1, express-session 1.19.0, multer 2.5.0, argon2 0.45.2, @nestjs/throttler 6.8.0, helmet 8.3.0, class-validator 0.15.1, class-transformer 0.5.1, rxjs 7.8.2 |
| Frontend | Vue 3.5.46, Vue Router 4.6.5, Pinia 4.1.0, Vite 8.4.1                                                                                                                                                                                               |
| Test     | Jest 30.5.2, ts-jest 29.4.15, Supertest 7.3.2, Vitest 5.1.2, Vue Test Utils 2.4.11, jsdom 29.1.1                                                                                                                                                    |
| Tooling  | TypeScript 5.9.3, ESLint 10.16.0, typescript-eslint 8.74.0, Prettier 3.10.1, npm-run-all2 8.0.4, ts-node 10.9.2 (skrip seed)                                                                                                                        |

Sengaja tidak di-upgrade. Periksa dulu sebelum menaikkan versi:

- **NestJS 11, bukan 12:** CLI 12 menarik paket yang membutuhkan Node 22.22.3, dan Nest 12 hanya mendukung ESM.
- **TypeScript 5.9.3:** versi yang dipakai Nest CLI 11. `ts-jest` dan `typescript-eslint` belum mendukung TypeScript 7.
- **multer 2.5.0:** versi yang dipakai `@nestjs/platform-express` 11.2.12. Upgrade keduanya bersamaan.
- **Prisma 7.10.1:** tag npm `latest` dari `prisma` adalah release candidate 8.0 yang membutuhkan Node 22.18.
- **Vue Router 4, jsdom 29, npm-run-all2 8, Vue Test Utils 2.4:** rilis yang lebih baru, atau paket yang ditariknya, membutuhkan Node yang lebih baru.

---

## 📝 Asumsi yang Dipakai

Asumsi berikut dipakai sebagai default dan **masih menunggu konfirmasi pemilik** (PRD bagian 13):

| #   | Pertanyaan terbuka                                                            | Default yang dipakai                                      |
| --- | ----------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | Protokol, endpoint, dan field SSO serta SIMPEG/SIASN                          | Hanya adapter dan driver `fake`; driver asli belum dibuat |
| 2   | Daftar final dokumen persyaratan                                              | 8 dokumen di PRD bagian 6.2                               |
| 3   | Cakupan Super Admin                                                           | Semua akses staf, ditambah user dan rollback              |
| 4   | NIP Super Admin pertama yang asli                                             | Tetap memakai placeholder demo                            |
| 5   | Jenis dan ukuran file                                                         | PDF saja; 5 MB untuk berkas usulan, 10 MB untuk regulasi  |
| 6   | Hasil MS/TMS, catatan, dan file lama setelah kirim ulang atau rollback        | Tetap disimpan, seperti versi Laravel                     |
| 7   | Bolehkah pegawai membuka berkas draf Admin Satker yang belum dikirim?         | Tidak                                                     |
| 8   | Rollback dari `selesai` saat pegawai sudah punya usulan aktif yang lebih baru | Diizinkan, karena pegawai boleh punya beberapa usulan     |
| 9   | Konten placeholder (tautan admin dummy, angka hero, kartu kontak)             | Dipertahankan apa adanya                                  |
| 10  | Apakah stack ini diterima oleh pihak yang nanti menjadi host?                 | Bukan penghalang untuk prototipe                          |

Perbedaan dengan versi Laravel:

- Kolom angka `form_usulan.status`, tabel `progress_berkas`, tautan berkas lama, dan redirect URL lama tidak dibawa, karena database dimulai kosong.
- Tabel usulan di dashboard staf memakai paginasi (15 per halaman).
- Tanggal disimpan dalam UTC dan ditampilkan dalam zona `Asia/Jakarta`.

---

## 📄 Lisensi & Hak Cipta

Hak Cipta © 2026 Tim Pembinaan JF — Biro SDM — Badan Pusat Statistik Republik Indonesia.
