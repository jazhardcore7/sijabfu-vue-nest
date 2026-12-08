# Laporan Tahap 2A: Revamp UI Tim JF

8 Desember 2026, branch `revamp-tim-jf-tahap-2a` (dibuat dari `main` setelah fast-forward ke `1c09f70`). Belum di-commit dan belum di-push.

Tahap 2A dari revamp UI semua role. Cakupannya role `tim_jf` (Tim Pembinaan JF BPS RI Pusat): menu baru, dashboard khusus Tim JF, review Pelaporan Angka Kredit, fitur baru Tabulasi, gaya halaman Tim JF lain, dan data dummy tambahan. Hak akses Tim JF tidak berubah, kecuali akses baru untuk review laporan dan Tabulasi.

Mockup tidak ikut terlampir di permintaan awal, jadi versi pertama dashboard dibuat dari deskripsi tugas. Setelah mockup diterima, tata letak dashboard disesuaikan dengan mockup (lihat bagian 2).

## Ringkasan

| Pemeriksaan | Hasil |
|---|---|
| `npm run lint` (ESLint, type check, Prettier) | Lulus |
| `npm run build` (backend dan frontend) | Lulus |
| Test backend (Jest, Supertest) | 536 dari 536 lulus (sebelumnya 523; +13 test) |
| Test frontend (Vitest) | 168 dari 168 lulus (sebelumnya 154; +14 test) |
| `npm run db:setup` dari database kosong | Bersih: 80 akun (20 per role), 50 usulan. Dijalankan dua kali tanpa data ganda |
| Cek di browser sebagai Tim JF | Semua skenario sesuai, lihat bagian "Verifikasi di browser" |
| Lebar 375px dan 1440px, mode terang dan gelap | Tidak ada scroll horizontal di 10 halaman Tim JF |
| Pegawai (Andi), Admin Satker provinsi 32, Super Admin | Menu dan dashboard sama seperti sebelumnya |

Total perubahan: 33 file diubah (+1.250 / −126 baris), 18 file kode baru, serta laporan ini dan 8 screenshot.

## Yang dikerjakan

### 1. Menu Tim JF

| Sebelum | Sesudah |
|---|---|
| Dashboard | Dashboard |
| Verifikasi Berkas Usulan Pegawai | Monitoring Progress UKOM |
| Monitoring Progress UKOM | Pelaporan Angka Kredit |
| Regulasi | Tabulasi |
| Chat Box (Messenger) | Regulasi |
| | Chat Box |

- Verifikasi tidak lagi punya item menu. Route `/verifikasi` dan `/verifikasi/:id` beserta fungsinya tetap ada. Halaman ini dibuka dari:
  - dashboard: tombol "Buka" per usulan dan link "Lihat semua" ke `/verifikasi`;
  - Monitoring: tombol "Verifikasi Berkas" pada usulan berstatus verifikasi atau perbaikan;
  - notifikasi "Usulan baru masuk" dan "Usulan dikirim ulang".
- Daftar Verifikasi tetap memuat semua usulan terkirim beserta filternya, jadi setiap usulan yang menunggu verifikasi bisa dicapai tanpa mengetik URL.
- "Chat Box (Messenger)" menjadi "Chat Box". Route tetap `messenger.index`, dan breadcrumb-nya juga menjadi "Chat Box" (disetujui sebagai K8).
- Badge role di chip user header bertuliskan "Admin JF" untuk `tim_jf`. `ROLE_LABELS` tidak diubah: panel profil tetap "Tingkatan: Tim Pembinaan JF", dan "Diajukan oleh" tetap memakai label lama.
- Menu role lain tidak berubah.

### 2. Dashboard Tim JF

Komponen baru `DashboardTimJf.vue`. Super Admin tetap memakai `DashboardStaff.vue` tanpa perubahan. Semua angka dihitung di server dari data asli.

| Bagian | Isi |
|---|---|
| Sapaan | "SELAMAT DATANG", nama user, tagline "Bersama membina, mengembangkan, dan mewujudkan ASN yang profesional." |
| Filter | Satu baris: label "Jabatan Fungsional", dropdown berikon cari ("Semua JF" dan 33 JF dari `JABATAN_FUNGSIONAL`), dan "Reset Filter" di ujung kanan. Teks "Seluruh data di bawah mengikuti JF yang dipilih." di bawah kartu. Pilihan disimpan di query `?jf=` dan dikirim ke server |
| Ringkasan | Kartu selebar penuh. Donut biru persentase usulan selesai, "Usulan selesai N", "N dari T usulan", lalu garis pemisah. Di kanan: "Alur Usulan" dengan "Total: T usulan" di ujung judul, satu bar bertumpuk per status dengan warna `--s-*-bar`, dan legenda satu baris berisi jumlah. Draf tidak dihitung |
| Tracking Progress Usulan | Kiri baris kedua. "N pengusul utama" di ujung judul; 5 satker dengan usulan terbanyak, masing-masing "selesai dari total · persen" dan progress bar. Satker diambil dari satker pegawai yang diusulkan saat ini |
| Perlu Perhatian | Kanan baris kedua. Usulan berstatus verifikasi (badge merah "Menunggu X hari") dan perbaikan (badge oranye "Perlu perbaikan"), paling lama di atas, maksimal 4 baris dengan link "Buka". Ujung judul berisi "N usulan tertunda · Lihat semua" ("Lihat semua" tidak ada di mockup, tetapi diminta tugas) |
| Tren Usulan 12 Bulan Terakhir | Kiri baris ketiga, lebih lebar. Rentang bulan ("Jan – Des 2026") di ujung judul. Line chart SVG buatan sendiri (tanpa library) berisi jumlah usulan per bulan menurut `submittedAt` (WIB), dengan garis grid putus-putus, area bergradasi, dan label bulan berselang. Bulan tertinggi ditandai titik biru dan labelnya ditebalkan; angka per bulan muncul sebagai tooltip dan di tabel tersembunyi untuk pembaca layar. Di layar kecil, label bulan diperbesar dan label terakhir yang berdempetan disembunyikan |
| Pengguna | Kanan baris ketiga. Daftar akun aktif per role (label di kiri, angka berformat `id-ID` di kanan): Pegawai, Admin Provinsi, Admin JF, Super Admin. Tanpa "Pimpinan", tanpa tombol "Tambah Admin Provinsi", dan tidak ikut filter JF |
| Empty state | Kalau JF terpilih tidak punya usulan: "Belum ada usulan JF X" dengan link "Tampilkan semua JF". Kartu Pengguna tetap tampil |

Aturan perhitungan:
- "Menunggu X hari" dihitung dari log status terakhir. Setiap perubahan status dicatat di log, jadi log terakhir adalah waktu masuk ke status sekarang. Kalau log tidak ada, yang dipakai `submittedAt`.
- JF yang tidak dikenal diabaikan dan dianggap "Semua JF".

![Dashboard Tim JF, bagian atas](img/tahap-2a-dashboard-atas.jpg)

![Dashboard Tim JF, Perlu Perhatian dan Tren](img/tahap-2a-dashboard-bawah.jpg)

![Dashboard Tim JF, mode gelap](img/tahap-2a-dashboard-gelap.jpg)

![Dashboard Tim JF, lebar 375px](img/tahap-2a-dashboard-375.jpg)

### 3. Review Pelaporan Angka Kredit

**Halaman Tim JF** (`/laporan-angka-kredit` dan `/laporan-angka-kredit/:id`):
- Daftar laporan semua pegawai, 15 per halaman.
  - Filter: tahun, status (Menunggu Review, Diterima, Perlu Perbaikan), satker, provinsi, dan cari nama/NIP.
  - Laporan yang menunggu review diberi tombol "Review"; laporan lain diberi tombol "Lihat".
- Detail menampilkan identitas pegawai, angka kredit, catatan pegawai, serta preview dan unduh bukti PDF.
- Review: "Diterima", atau "Perlu Perbaikan" dengan catatan wajib (dicek di browser dan di server).
  - Reviewer dan waktu review disimpan.
  - Satu laporan hanya bisa direview sekali per pengiriman. Review kedua mendapat 422.

**Sisi Pegawai** (satu-satunya perubahan untuk Pegawai; dashboard Pegawai tidak diubah):
- Kartu "Laporan Tahun 2026" dan tabel "Riwayat Laporan" menampilkan status review beserta catatan Tim JF.
- Laporan berstatus "Perlu Perbaikan" (tahun berapa pun) muncul di kartu "Laporan Perlu Perbaikan". Pegawai bisa mengunggah bukti baru dan catatan, lalu mengirim ulang.
- Setelah dikirim ulang:
  - status kembali "Menunggu Review", dan reviewer, waktu review, serta catatan review dikosongkan;
  - bukti lama dihapus;
  - angka kredit tahun berjalan diambil ulang dari nilai yang tersimpan, sedangkan angka kredit tahun sebelumnya tetap.

**Notifikasi:** pegawai mendapat notifikasi lewat `NotificationDispatcher`:
- kategori `angka_kredit`;
- event `laporanDiterima` atau `laporanPerbaikan`;
- pesan berisi catatan review;
- link ke `/pelaporan-angka-kredit`.

Super Admin boleh membuka semua endpoint ini di server. Menunya baru ditambahkan di tahap Super Admin.

![Daftar laporan untuk review](img/tahap-2a-daftar-laporan.jpg)

![Detail laporan setelah review Perlu Perbaikan](img/tahap-2a-review-laporan.jpg)

![Halaman Pegawai dengan laporan Perlu Perbaikan](img/tahap-2a-pegawai-perbaikan.jpg)

### 4. Tabulasi

Halaman `/tabulasi`:
- Tabel rekap usulan.
  - Baris adalah satker, dikelompokkan per provinsi. Pusat di paling atas, lalu provinsi menurut kode, lalu "Satker belum diisi".
  - Kolom berisi jumlah per status, total, dan persen selesai.
  - Ada baris total di paling bawah.
- Filter Jabatan Fungsional dan tahun (dari `submittedAt`, WIB). Filter disimpan di query URL.
- "Ekspor CSV" mengunduh tabel sesuai filter yang dipakai server. Detail file:
  - dibuat di server tanpa dependency baru;
  - UTF-8 dengan BOM;
  - pemisah `;`, sesuai pemisah daftar Excel berbahasa Indonesia (disetujui sebagai K7);
  - baris diakhiri CRLF;
  - nama file mengikuti filter, misalnya `tabulasi-usulan-2026-Statistisi.csv`;
  - nama satker yang diawali `=`, `+`, `-`, atau `@` diberi awalan `'` supaya tidak dijalankan sebagai formula.

Pengelompokan satker sama dengan kartu Tracking Progress di dashboard:
- Pusat menjadi satu baris "BPS RI Pusat".
- Satker Daerah dikenali dari `satkerKode`, dan namanya diambil dari `unitKerja` pegawainya.

![Tabulasi dengan filter Statistisi 2026](img/tahap-2a-tabulasi.jpg)

### 5. Halaman Tim JF lain

Monitoring Progress UKOM, Verifikasi (index dan detail), Kelola Regulasi, dan Messenger sudah memakai kartu `.card` dengan radius `--r-xl` dari tahap 1. Tahap ini menyamakan sisanya:
- Kartu usulan di Monitoring (`.usulan-item-card`) memakai radius `--r-xl`.
- Kotak aksi Monitoring (`.control-panel-box`) memakai radius `--r-lg`.
- Kartu statistik Monitoring tidak lagi punya garis aksen tebal di atas. Warna status tampil sebagai titik, dengan radius `--r-xl`. Aturan ini hanya berlaku di halaman Monitoring; dashboard Admin Satker yang juga memakai `.stat-card` tidak berubah.
- Daftar thread dan header percakapan Messenger memakai radius `--r-xl`. Thread aktif tidak lagi memakai garis kiri, tetapi latar `--c-sidebar-active` seperti menu sidebar.

Alur, field, validasi, dan endpoint tidak berubah. Halaman ini juga dibuka Super Admin, jadi perubahan gayanya ikut terlihat di sana.

### 6. Perbaikan kecil dari tahap 1

`assertFakeDriver(name, sistem = 'SSO/SIMPEG')` sekarang menerima nama sistem, dan Harmonis memberikan `'Harmonis'`. Pesan production untuk Harmonis menjadi: `Driver Harmonis "fake" tidak diizinkan di production.` Pesan SSO dan SIMPEG tidak berubah.

## Model dan endpoint baru

**Perubahan schema** (migrasi `20261208090000_laporan_ak_review`, disetujui sebagai K5):

| Model | Perubahan |
|---|---|
| `LaporanAngkaKredit` | `status`: `terkirim` (Menunggu Review, default lama tetap), `diterima`, `perbaikan`. Kolom baru `reviewCatatan String?`, `reviewedById Int?` (relasi `laporanReviewer` ke `User`), `reviewedAt DateTime?`. Indeks baru `@@index([status])` |
| `User` | Relasi balik `laporanReviewed` |

Data lama tidak perlu dikonversi karena default `terkirim` tetap.

**Endpoint baru:**

| Method | Path | Role | Fungsi |
|---|---|---|---|
| GET | `/api/dashboard?jf=` | tim_jf | Respons `type: 'tim_jf'` (route lama; Super Admin tetap `type: 'staf'`) |
| GET | `/api/laporan-angka-kredit?tahun&status&satker&provinsi&q&page` | tim_jf, super_admin | Daftar laporan, 15 per halaman, beserta opsi filter |
| GET | `/api/laporan-angka-kredit/:id` | tim_jf, super_admin | Detail laporan dan hasil review |
| GET | `/api/laporan-angka-kredit/:id/bukti?mode=preview` | tim_jf, super_admin | PDF bukti, inline atau unduhan |
| POST | `/api/laporan-angka-kredit/:id/review` | tim_jf, super_admin | `{hasil: 'diterima' \| 'perbaikan', catatan}`; perbaikan wajib berisi catatan; hanya untuk status `terkirim` |
| POST | `/api/angka-kredit/laporan/:tahun/kirim-ulang` | pegawai | Multipart `bukti` dan `catatan`; hanya laporan sendiri yang berstatus `perbaikan` |
| GET | `/api/tabulasi?jf&tahun` | tim_jf, super_admin | Tabel rekap |
| GET | `/api/tabulasi/ekspor?jf&tahun` | tim_jf, super_admin | CSV |

**Bentuk respons dashboard Tim JF:** `{ type, jf, jfOptions, ringkasan: { total, selesai, persenSelesai, perStatus }, tracking[], perluPerhatian: { total, items[] }, tren[], pengguna[] }`.

**Route frontend baru:** `/laporan-angka-kredit`, `/laporan-angka-kredit/:id`, dan `/tabulasi` (untuk staf). Ikon baru: `table`.

## Data dummy

Data ditambahkan lewat `backend/prisma/seed.ts` dan `seed-data.ts`. Jumlah akun tetap 80 (20 per role).

**Usulan historis:** 32 usulan berstatus selesai (`USULAN_HISTORIS`).

| Hal | Isi |
|---|---|
| Waktu | Dikirim 10 November 2025 sampai 5 Oktober 2026; setiap bulan dari Januari sampai Oktober 2026 terisi, dua usulan tahun 2025 membuat filter tahun berarti |
| JF | 7 JF: Statistisi, Pranata Komputer, Asisten Statistisi, Analis SDM Aparatur, Perencana, Pranata Humas, Arsiparis |
| Pegawai | 13 pegawai Pusat dan Daerah. Andi, Budi, pegawai yang punya draf, dan pegawai tanpa usulan tidak dipakai, supaya dashboard demo dan empty state mereka tetap sama |
| Riwayat | kirim, kadang TMS lalu kirim ulang (8 usulan), MS, surat, sertifikat. Semuanya sah menurut state machine dan dibuat dengan notifikasi lewat dispatcher |
| Urutan | Usulan historis dibuat **sebelum** usulan aktif. Setiap usulan selesai sebelum usulan berikutnya dari pegawai yang sama dibuat, jadi usulan aktif tetap yang terbaru menurut `id` dan tetap satu per pegawai |

| Status usulan | Tahap 1 | Tahap 2A |
|---|---|---|
| Draf | 2 | 2 |
| Verifikasi | 5 | 5 |
| Perbaikan | 3 | 3 |
| Disetujui | 3 | 3 |
| Ditetapkan | 2 | 2 |
| Selesai | 3 | 35 |
| Total | 18 | 50 |

Usulan terkirim tersebar di 10 satker (Pusat dihitung satu). Dashboard Tim JF menghitung 48 usulan, 35 di antaranya selesai (73%).

**Review laporan angka kredit:** laporan yang sudah ada mendapat status review. Reviewer-nya akun demo Tim JF, dan notifikasinya dibuat lewat dispatcher.

| Tahun | Diterima | Perlu Perbaikan | Menunggu Review |
|---|---|---|---|
| 2025 | 12 | 2 (termasuk Andi, untuk demo kirim ulang) | 1 |
| 2026 | 4 | 2 | 4 |

Seed tetap deterministik dan idempotent: usulan dikunci lewat `nomorSurat`, dan laporan lewat `userId` + `tahun`. Seed membuat 1.364 notifikasi; notifikasi sebelum 1 Desember 2026 ditandai sudah dibaca.

## Pengujian

### Test baru

| File | Yang diuji |
|---|---|
| `backend/test/laporan-angka-kredit.spec.ts` (6) | Daftar 15 per halaman dengan filter tahun, status, satker, provinsi, dan nama/NIP; detail dan bukti PDF; Diterima beserta reviewer, waktu, notifikasi, dan 422 untuk review kedua; Perlu Perbaikan wajib catatan, dan notifikasi memuat catatan; kirim ulang oleh pegawai (bukti diganti, file lama dihapus, kembali menunggu review, angka kredit tahun lalu tetap); 403 untuk pegawai dan admin_satker, dan Tim JF tidak bisa kirim ulang |
| `backend/test/tabulasi.spec.ts` (4) | Urutan kelompok (Pusat, provinsi, tanpa satker), baris total, persen; filter JF dan tahun dengan batas WIB; nilai tidak dikenal diabaikan; isi CSV (BOM, header, `;`, CRLF, baris total, nama file); 403 untuk pegawai dan admin_satker |
| `backend/test/dashboard.spec.ts` (+3) | Angka dashboard Tim JF dengan dan tanpa filter JF (ringkasan, tracking, tren, Pengguna tidak ikut filter, empty state); Perlu Perhatian (urutan, maksimal 4, jumlah hari dari log terakhir); Tim JF mendapat `type: 'tim_jf'` dengan filter dari query, dan Super Admin tetap `staf` |
| `backend/test/angka-kredit.spec.ts` | Pesan production Harmonis tidak lagi menyebut SSO/SIMPEG |
| `backend/test/seed.spec.ts` | Sebaran usulan historis (12 bulan 2026, minimal 7 JF, minimal 10 satker); status review laporan beserta reviewer dan catatan |
| `backend/test/roles.spec.ts` | 7 route baru di route matrix |
| `frontend/src/pages/dashboard-pages.spec.ts` (+4) | Semua kartu dashboard Tim JF (termasuk rentang bulan, label bulan berselang, bulan puncak, dan format angka `14.820`); filter JF di URL dan dikirim ke server, serta Reset Filter; "Buka" dan "Lihat semua" membuka Verifikasi; empty state JF dengan kartu Pengguna tetap tampil |
| `frontend/src/pages/laporan-ak-pages.spec.ts` (4) | Daftar dan filter; detail, bukti, Perlu Perbaikan wajib catatan, hasil review; Diterima; bukan halaman pegawai dan Admin Satker |
| `frontend/src/pages/tabulasi-pages.spec.ts` (3) | Tabel per provinsi dan baris total; filter di URL dan link ekspor mengikuti filter; empty state; bukan halaman pegawai dan Admin Satker |
| `frontend/src/pages/angka-kredit-pages.spec.ts` (+2) | Status review dan catatan di halaman pegawai; kirim ulang laporan Perlu Perbaikan dengan bukti baru |
| `frontend/src/layouts/layout.spec.ts` (+1) | Menu Tim JF baru; badge "Admin JF" hanya di chip header; `/verifikasi` dan `/verifikasi/:id` tetap bisa dibuka Tim JF |

### Perubahan angka dan assertion pada test lama

| Test | Sebelum | Sesudah | Alasan |
|---|---|---|---|
| `seed.spec`: jumlah usulan | 18 | 50 | 32 usulan historis |
| `seed.spec`: usulan selesai | 3 | 35 | Usulan historis berstatus selesai |
| `seed.spec`: jumlah usulan setelah seed kedua | 18 | 50 | Sama |
| `seed.spec`: timeout | 60 dtk (seed), 30 dtk (seed ulang) | 120 dtk, 60 dtk | Notifikasi dan berkas untuk 50 usulan |
| `seed.spec`: notifikasi Andi | Jumlah 1 | Event `['decide', 'laporanPerbaikan']` | Andi mendapat notifikasi review laporan 2025 |
| `dashboard.spec`: tabel usulan staf (FR-DASH-4) | Dibuka sebagai tim_jf, `superAdmin` null | Dibuka sebagai super_admin, `superAdmin` tidak null | Tim JF punya dashboard sendiri; assertion halaman dan filter tetap sama |
| `dashboard-pages.spec`: dashboard staf (FR-DASH-4) | Akun tim_jf | Akun super_admin | Sama |
| `angka-kredit-pages.spec`: laporan terkirim | Teks "Terkirim" | Badge "Menunggu Review" | Status sekarang menunjukkan tahap review |
| `layout.spec`: menu tim_jf | 5 item lama | 6 item baru | Menu baru |

Tidak ada test yang dihapus, dan tidak ada assertion yang dilemahkan.

## Verifikasi di browser

`backend/dev.db` lama dikunci oleh dev server dari sesi lain. Dengan persetujuan Anda, server itu dihentikan, lalu `dev.db` dihapus dan dibuat ulang dengan `npm run db:setup` (K6). Preview memakai konfigurasi `sijabfu-dev` di `.claude/launch.json`.

| Skenario | Hasil |
|---|---|
| Tim JF, dashboard 1440px mode terang | Semua kartu terisi: 48 usulan, 35 selesai (73%), 5 satker, 8 usulan tertunda, tren dengan puncak November 2026 (8), Pengguna 20/20/20/20 |
| Filter JF Pranata Komputer | URL menjadi `?jf=Pranata+Komputer`. Ringkasan menjadi 8 dari 11, tracking 3 satker, Perlu Perhatian 2, tren ikut berubah; Pengguna tetap 20/20/20/20 |
| Filter JF Dokter | Empty state "Belum ada usulan JF Dokter", kartu Pengguna tetap tampil |
| "Buka" dan "Lihat semua" | Masing-masing membuka `/verifikasi/33` (Pemeriksaan Berkas) dan `/verifikasi` (48 usulan) |
| Review laporan | Siti Nurhaliza Lubis 2026: Perlu Perbaikan tanpa catatan ditolak validasi browser; dengan catatan tersimpan bersama reviewer dan waktu. Bukti terbuka sebagai `application/pdf` inline |
| Notifikasi pegawai | Siti menerima "Laporan angka kredit perlu perbaikan" beserta catatannya, dengan link ke `/pelaporan-angka-kredit` |
| Kirim ulang oleh pegawai | Andi: kartu "Laporan Perlu Perbaikan" tahun 2025 dengan catatan Tim JF. Kirim ulang (multipart dari sesi Andi) berhasil, dan riwayat 2025 menjadi "Menunggu Review" |
| Tabulasi Statistisi 2026 | Tabel per provinsi dan total 23 usulan (57% selesai). Respons ekspor: `text/csv; charset=utf-8`, attachment `tabulasi-usulan-2026-Statistisi.csv`, diawali BOM `EF BB BF`, pemisah `;`, baris total sama dengan tabel |
| Monitoring, Messenger | Gaya baru; tombol "Verifikasi Berkas" di Monitoring tersedia |
| 10 halaman Tim JF di 375px | Tidak ada scroll horizontal (dashboard, dashboard kosong, Monitoring, Verifikasi index dan detail, daftar dan detail laporan, Tabulasi, Kelola Regulasi, Messenger) |
| Mode gelap 1440px dan 375px | Semua kartu terbaca dan memakai token gelap |
| Pegawai Andi | Menu sama seperti tahap 1; dashboard sama (Verifikasi, 62,5, 3 aktivitas, banner laporan) |
| Admin Satker provinsi 32 | Menu sama. Dashboard Admin Satker memakai komponen lama; angkanya naik karena usulan historis Daerah diajukan oleh Admin Satker provinsinya. Review laporan dan Tabulasi mendapat 403 |
| Super Admin | Menu sama; dashboard staf lama (grafik, kartu SSO, user per role). Review laporan dan Tabulasi mendapat 200 di server |

Yang tidak dicoba di browser:
- Unggah lewat file picker tidak bisa diotomasi. Kirim ulang diuji dengan request multipart dari sesi pegawai, dan juga ditutup oleh test backend dan frontend.
- File CSV diperiksa lewat `fetch` ke link "Ekspor CSV" yang sama, tidak disimpan ke disk.

## Keputusan yang disetujui

| Kode | Keputusan |
|---|---|
| K5 | Kolom review `reviewCatatan`, `reviewedById`, `reviewedAt`, nilai status `diterima` dan `perbaikan`, dan indeks `status` pada `LaporanAngkaKredit`, beserta migrasinya |
| K6 | `backend/dev.db` lokal dihapus dan dibuat ulang dari kosong, supaya usulan historis mendapat `id` lebih kecil daripada usulan aktif. Dev server sesi lain yang mengunci file itu dihentikan |
| K7 | CSV Tabulasi memakai pemisah `;` |
| K8 | Breadcrumb Messenger ikut menjadi "Chat Box" |

Tidak ada dependency baru dan tidak ada file yang dihapus (selain `dev.db` di K6).

## Catatan untuk tahap berikutnya

- **Mockup yang diterima hanya untuk dashboard Tim JF**, dan dashboard sudah disesuaikan dengannya. Halaman Pelaporan Angka Kredit, Tabulasi, dan halaman Tim JF lain masih mengikuti gaya tahap 1 dan mungkin perlu disesuaikan bila ada mockup-nya.
- **Perbedaan yang disengaja dari mockup dashboard:** tanpa baris "Pimpinan" dan tombol "Tambah Admin Provinsi"; ada link "Lihat semua" di Perlu Perhatian; "Reset Filter" berwarna abu-abu saat belum ada filter; angka dari data asli.
- **Super Admin** sudah boleh membuka review laporan dan Tabulasi di server, tetapi belum ada menunya. Tambahkan di tahap Super Admin.
- **Angka dashboard Admin Satker dan Super Admin naik** karena usulan historis, walaupun kodenya tidak diubah. Contohnya Admin Satker 32 sekarang punya 7 usulan, bukan 3. Kartu Aktivitas Terakhir milik pegawai yang mendapat usulan historis juga bisa menampilkan log lama.
- **`.stat-card`** di dashboard Admin Satker masih memakai garis aksen atas. Rapikan saat revamp Admin Satker.
- **Review bersifat final** sampai pegawai mengirim ulang. Belum ada cara bagi Tim JF untuk mengubah review yang sudah disimpan.
- **Nama satker Daerah** diambil dari `unitKerja` pegawai, karena belum ada tabel satker. Akun demo dari fake directory memakai nama seperti "BPS Provinsi Contoh".
- **Prettier harus dijalankan dari root.** Kalau dijalankan dari folder `frontend`, `.prettierignore` di root tidak terbaca dan `sijabfu.css` ikut diformat ulang.
- Data dummy masih memakai tahun tetap 2026, seperti di tahap 1.
- Tahap berikutnya: Admin Provinsi (`admin_satker`), lalu Super Admin.

## Daftar file

**Backend baru:**
- `src/laporan-angka-kredit/` (4 file)
- `src/tabulasi/` (3 file)
- `prisma/migrations/20261208090000_laporan_ak_review/migration.sql`
- `test/laporan-angka-kredit.spec.ts`
- `test/tabulasi.spec.ts`

**Backend diubah:**
- Prisma: `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/seed-data.ts`
- Kode aplikasi:
  - `src/app.module.ts`, `src/common/domain.ts`
  - `src/dashboard/dashboard.controller.ts`, `src/dashboard/dashboard.module.ts`, `src/dashboard/dashboard.service.ts`
  - `src/angka-kredit/angka-kredit.controller.ts`, `src/angka-kredit/angka-kredit.service.ts`
  - `src/notifications/notification-dispatcher.ts`
  - `src/harmonis/harmonis.service.ts`, `src/sso/fake-driver.ts`
- Test: `test/angka-kredit.spec.ts`, `test/dashboard.spec.ts`, `test/roles.spec.ts`, `test/seed.spec.ts`

**Frontend baru:**
- Komponen dan halaman: `src/components/DashboardTimJf.vue`, `src/pages/LaporanAngkaKreditPage.vue`, `src/pages/LaporanAngkaKreditDetailPage.vue`, `src/pages/TabulasiPage.vue`
- API: `src/api/laporan-angka-kredit.ts`, `src/api/tabulasi.ts`
- Test: `src/pages/laporan-ak-pages.spec.ts`, `src/pages/tabulasi-pages.spec.ts`

**Frontend diubah:**
- Layout dan routing: `src/layouts/menus.ts`, `src/layouts/AppLayout.vue`, `src/router/index.ts`
- Halaman: `src/pages/DashboardPage.vue`, `src/pages/AngkaKreditPage.vue`, `src/pages/MonitoringPage.vue`
- Komponen: `src/components/ListFilterBar.vue` (filter tahun), `src/components/icons.ts`
- API: `src/api/dashboard.ts`, `src/api/angka-kredit.ts`
- Gaya: `src/assets/sijabfu.css` (6 aturan)
- Test: `src/layouts/layout.spec.ts`, `src/pages/dashboard-pages.spec.ts`, `src/pages/angka-kredit-pages.spec.ts`

**Dokumen:**
- `docs/PRD.md` (3.2, 3.3, FR-DASH-4a)
- `README.md`
- `docs/LAPORAN_TAHAP_2A.md`
- `docs/img/tahap-2a-*.jpg` (8 screenshot)
