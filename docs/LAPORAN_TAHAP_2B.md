# Laporan Tahap 2B: Revamp UI Admin Provinsi

8 Desember 2026, branch `revamp-admin-provinsi-tahap-2b` (dibuat dari `main` di `88b1b8b`). Belum di-commit dan belum di-push.

Tahap 2B dari revamp UI semua role. Cakupannya role `admin_satker` (Admin Satuan Kerja Provinsi, di header tampil sebagai "Admin Provinsi"): menu baru, dashboard satu provinsi mengikuti mockup, halaman Pelaporan Angka Kredit provinsi (hanya baca), dan data dummy Jawa Barat. Rujukannya dua mockup dashboard Admin Provinsi, dengan dan tanpa filter "Statistisi".

## Ringkasan

| Pemeriksaan | Hasil |
|---|---|
| `npm run lint` (ESLint, type check, Prettier) | Lulus |
| `npm run build` (backend dan frontend) | Lulus |
| Test backend (Jest, Supertest) | 538 dari 538 lulus (sebelumnya 536; +2 test) |
| Test frontend (Vitest) | 172 dari 172 lulus (sebelumnya 168; +4 test) |
| `npm run db:setup` dari database kosong | Bersih: 80 akun (20 per role), 50 usulan. Dijalankan dua kali tanpa data ganda |
| Cek di browser sebagai Admin Provinsi Jawa Barat | Semua skenario sesuai, lihat bagian "Verifikasi di browser" |
| Lebar 375px dan 1440px, mode terang dan gelap | Tidak ada scroll horizontal di 11 halaman Admin Provinsi |
| Tim JF, Pegawai (Andi), Super Admin | Menu dan dashboard sama seperti sebelumnya |

## Keputusan sebelum mulai

| Kode | Pertanyaan | Keputusan |
|---|---|---|
| K9 | Arti kartu "Antrean Verifikasi" dengan tombol "Verifikasi" di mockup | Hanya pemantauan. Kartu berisi usulan provinsi yang menunggu verifikasi Tim JF dan laporan angka kredit yang menunggu review, dengan tombol "Lihat". State machine dan hak verifikasi tidak berubah |
| K10 | Cakupan data dashboard | Seluruh provinsi, menurut satker pegawai saat ini, siapa pun pengajunya. Hanya baca. Edit dan kirim ulang tetap hanya untuk usulan sendiri |
| K11 | Menu | Mengikuti mockup: "Tim Kerja" hilang dari menu (route tetap ada), "Pelaporan Angka Kredit" ditambahkan |
| K12 | Data dummy | Tiga pegawai dummy dipindah ke Jawa Barat |
| K13 | Akses Admin Provinsi ke bukti PDF laporan AK pegawai provinsinya | Disetujui |
| K14 | Membuat ulang `backend/dev.db` | Disetujui |
| K15 | Menulis ulang test dashboard Admin Satker dan FR-SATKER-5/15 | Disetujui |

## Yang dikerjakan

### 1. Menu dan header

- Menu Admin Provinsi: Dashboard, Pengajuan Usulan, Pelacakan Status, Pelaporan Angka Kredit, Regulasi, Chat Box.
- Badge di chip header bertuliskan "Admin Provinsi". `ROLE_LABELS` tidak diubah, jadi panel profil tetap "Tingkatan: Admin Satuan Kerja Provinsi".
- Dashboard Admin Provinsi kini memakai tata letak lebar penuh seperti role lain.

### 2. Dashboard Admin Provinsi

`DashboardSatker.vue` ditulis ulang di file yang sama. Semua angka dihitung di server dari data asli.

| Bagian | Isi |
|---|---|
| Sapaan | "SELAMAT DATANG", nama, "BPS Provinsi Jawa Barat". Kalau provinsi akun kosong, muncul peringatan dan semua kartu kosong |
| Filter | Sama seperti Tim JF dan disimpan di `?jf=`. Saat filter aktif, keterangannya menjadi "Menampilkan data Jabatan Fungsional Statistisi di Provinsi Jawa Barat." |
| Ringkasan | Donut dan Alur Usulan seperti Tim JF, dibatasi pada provinsi |
| Antrean Verifikasi | Judul mengikuti JF ("Antrean Verifikasi Statistisi") dan diberi keterangan "N berkas menunggu verifikasi". Isinya usulan berstatus verifikasi dan laporan angka kredit yang menunggu review Tim JF, dari yang paling lama, maksimal 5 baris. Kolom Jenis berisi "Usulan UKOM" (atau jenis usulannya) dan "Angka Kredit". Kolom Menunggu berisi "Hari ini", "N hari", atau badge merah "Menunggu N hari" mulai 7 hari. Tombol "Lihat" membuka detail laporan, atau Pelacakan untuk usulan yang diajukan admin sendiri. Usulan yang diajukan admin lain ditandai "Diajukan admin lain". Di layar kecil, baris tabel menjadi kartu bertumpuk |
| Tracking per Kabupaten/Kota | Semua satker di provinsi yang punya usulan, total terbanyak di atas. Saat filter aktif, keterangannya "N dari T · Jawa Barat" |
| Pegawai di Wilayah | Pegawai dalam cakupan admin (FR-SATKER-8), urut nama, maksimal 5. Badge status usulan terbaru: Draf, Proses Verifikasi, Perbaikan, Siap UKOM (disetujui atau ditetapkan), Selesai, atau Belum mengusulkan. Badge tambahan "Belum Lapor AK" kalau belum ada laporan tahun ini. "Ajukan Usulan" hanya muncul kalau pegawai tidak punya usulan aktif. Link "Lihat semua (N pegawai)" ke Pilih Pegawai. Filter JF memakai `jabatan` pegawai |
| Empty state | Kalau tidak ada usulan (atau JF terpilih kosong), ringkasan, antrean, dan tracking diganti satu pesan. Kartu Pegawai tetap tampil |

Kartu lama "Usulan dalam Proses", grafik per status, dan "5 notifikasi" diganti oleh kartu-kartu di atas. Notifikasi tetap ada di lonceng.

**Bagian yang dipakai bersama Tim JF.** Filter JF, kartu ringkasan, dan kartu tracking sekarang menjadi komponen bersama:
- komponennya `DashboardJfFilter.vue`, `DashboardRingkasan.vue`, dan `DashboardTracking.vue`;
- gaya kartu umumnya (`.tj-*`) dipindah ke `sijabfu.css`;
- class dan atribut tidak berubah, jadi test dan tampilan dashboard Tim JF tetap sama.

![Dashboard Admin Provinsi, bagian atas](img/tahap-2b-dashboard-atas.jpg)

![Dashboard Admin Provinsi, Tracking dan Pegawai di Wilayah](img/tahap-2b-dashboard-bawah.jpg)

![Dashboard Admin Provinsi dengan filter Statistisi](img/tahap-2b-dashboard-statistisi.jpg)

![Dashboard Admin Provinsi, mode gelap](img/tahap-2b-dashboard-gelap.jpg)

![Dashboard Admin Provinsi, lebar 375px, mode gelap](img/tahap-2b-dashboard-375.jpg)

### 3. Pelaporan Angka Kredit untuk Admin Provinsi (hanya baca)

Halaman `/satker/angka-kredit` dan `/satker/angka-kredit/:id` memakai ulang halaman review Tim JF dalam mode hanya baca (prop `satker`):
- isinya laporan pegawai dalam cakupan admin;
- filter tahun, status, dan cari nama/NIP, tanpa filter satker dan provinsi;
- semua baris diberi tombol "Lihat";
- detail menampilkan angka kredit, catatan pegawai, status, catatan Tim JF, serta preview dan unduh bukti PDF;
- tidak ada formulir review.

![Detail laporan angka kredit untuk Admin Provinsi](img/tahap-2b-laporan-ak.jpg)

### 4. Halaman Admin Provinsi lainnya

Pengajuan Usulan, Pilih Pegawai, formulir usulan, dan Pelacakan (daftar dan detail) sudah memakai kartu, tabel, dan badge bersama dari tahap 1 dan 2A. Saya cek di browser dan tampilannya sudah sesuai, jadi tidak ada perubahan kode di halaman-halaman itu.

## Endpoint

| Method | Path | Role | Fungsi |
|---|---|---|---|
| GET | `/api/dashboard?jf=` | admin_satker | Bentuk baru `type: 'admin_satker'`: `{ provinsi, unitKerja, jf, jfOptions, ringkasan, antrean: { total, items[] }, tracking[], pegawai: { total, items[] } }` |
| GET | `/api/satker/angka-kredit?tahun&status&q&page` | admin_satker | Laporan pegawai dalam cakupan, 15 per halaman |
| GET | `/api/satker/angka-kredit/:id` | admin_satker | Detail; laporan di luar cakupan mendapat 403 |
| GET | `/api/satker/angka-kredit/:id/bukti?mode=preview` | admin_satker | PDF bukti; di luar cakupan mendapat 403 |

`LaporanAngkaKreditService` (`list`, `detail`, `bukti`) sekarang menerima cakupan opsional. Tanpa cakupan perilakunya sama seperti tahap 2A.

Tidak ada perubahan schema, migrasi, maupun dependency.

## Data dummy

| Perubahan | Isi |
|---|---|
| Bambang Setiawan | Dari BPS Provinsi Jawa Timur (3500) ke BPS Kabupaten Bogor (3201) |
| Rina Marlina | Dari BPS Kota Semarang (3374) ke BPS Kabupaten Bekasi (3216) |
| Yusuf Maulana | Dari BPS Kota Yogyakarta (3471) ke BPS Kota Cirebon (3274) |
| Nomor surat usulan aktif ketiganya | Kode provinsi `33000`, `35000`, dan `34000` menjadi `32000` |
| Usulan aktif Yusuf | Ditambah langkah "kirim ulang" setelah TMS, sehingga statusnya kembali verifikasi. Status usulan aktif: verifikasi 5 → 6, perbaikan 3 → 2 |
| Laporan 2026 | Rina menjadi "menunggu review", Nur Aisyah menjadi "diterima". Jumlah per status tetap sama |

Jumlah akun tetap 20 per role, dan 9 akun demo tidak diubah. Jawa Barat sekarang punya 6 pegawai di 6 satker. Lima satker punya usulan terkirim, karena Kab. Bandung hanya punya draf.

Contoh untuk Admin Satker Jawa Barat:
- 17 usulan, 13 di antaranya selesai (76%);
- 2 berkas di antrean (Yusuf, Rina);
- 5 baris tracking.

Seed tidak mengubah akun yang sudah ada, jadi `backend/dev.db` lokal dibuat ulang dari kosong (K14).

## Pengujian

### Test baru dan yang ditulis ulang

| File | Yang diuji |
|---|---|
| `backend/test/dashboard.spec.ts` (Admin Satker: 2 test lama diganti 3 test baru) | Seluruh provinsi siapa pun pengajunya; provinsi lain dan Pusat tidak ikut; ringkasan; isi dan urutan antrean, jumlah hari, label, dan `bisaDibuka`; tracking; Pegawai di Wilayah (status, Belum Lapor AK, Ajukan, maksimal 5); semua kartu mengikuti filter JF, termasuk lewat API; provinsi kosong |
| `backend/test/laporan-angka-kredit.spec.ts` (+1) | Admin Provinsi hanya melihat laporan pegawai provinsinya; filter; satker dan provinsi diabaikan; detail tanpa review; bukti PDF; 403 untuk laporan di luar cakupan; review mendapat 403; Tim JF mendapat 403 di route satker |
| `backend/test/roles.spec.ts` | 3 route baru di route matrix |
| `backend/test/seed.spec.ts` | Jawa Barat punya usulan terkirim di 5 satker |
| `frontend/src/pages/dashboard-pages.spec.ts` (Admin Satker: 2 test lama diganti 3 test baru) | Semua kartu; link "Lihat" ke laporan dan Pelacakan; "Diajukan admin lain"; "Hari ini" dan badge merah; judul dan keterangan saat filter aktif; filter di URL; peringatan provinsi kosong dan empty state |
| `frontend/src/pages/laporan-ak-pages.spec.ts` (+3) | Daftar provinsi tanpa filter satker dan provinsi, semua tombol "Lihat"; detail tanpa formulir review dengan URL bukti satker; bukan halaman Tim JF dan pegawai |
| `frontend/src/layouts/layout.spec.ts` | Menu Admin Satker baru; badge "Admin Provinsi" di header dan nama lengkap di panel profil |

### Perubahan angka dan assertion pada test lama

| Test | Sebelum | Sesudah | Alasan |
|---|---|---|---|
| `dashboard.spec`: Admin Satker | "Hanya yang diajukan sendiri", maksimal 10 usulan belum selesai | Cakupan provinsi, antrean, tracking, pegawai | Dashboard baru (K10, K15) |
| `dashboard-pages.spec`: Admin Satker | Kartu angka, grafik, "Usulan dalam Proses", layout tidak lebar penuh | Kartu baru, layout lebar penuh | Dashboard baru (K15) |
| `seed.spec`: status usulan | verifikasi 5, perbaikan 3 | verifikasi 6, perbaikan 2 | Usulan Yusuf dikirim ulang |
| `layout.spec`: menu Admin Satker | Dengan Tim Kerja, tanpa Pelaporan Angka Kredit | Sebaliknya | Menu baru (K11) |
| `layout.spec`: badge Admin Satker | "Admin Satuan Kerja Provinsi" | "Admin Provinsi", nama lengkap di panel profil | Badge pendek di header |

## Verifikasi di browser

`backend/dev.db` dibuat ulang dengan `npm run db:setup`, lalu dicek di preview `sijabfu-dev` dengan akun Admin Satker Jawa Barat.

| Skenario | Hasil |
|---|---|
| Dashboard 1440px, mode terang | Mirip mockup: "BPS Provinsi Jawa Barat", 76% (13 dari 17), antrean 2 berkas (Rina "Angka Kredit, Menunggu 16 hari", Yusuf "Usulan UKOM, Menunggu 8 hari"), 5 baris tracking, 5 pegawai dengan badge dan "Ajukan Usulan" untuk Rina |
| Filter Statistisi | URL `?jf=Statistisi`; keterangan "Menampilkan data Jabatan Fungsional Statistisi di Provinsi Jawa Barat."; 71% (5 dari 7); "Antrean Verifikasi Statistisi" berisi 1 berkas; tracking "5 dari 7 · Jawa Barat"; "Pegawai Statistisi di Wilayah" |
| "Lihat" laporan | Membuka `/satker/angka-kredit/22` tanpa formulir review; bukti terbuka sebagai `application/pdf` |
| "Lihat" usulan | Membuka Pelacakan Yusuf (`/satker/pelacakan/48`) |
| Pengajuan, Pilih Pegawai, Pelacakan | Tampil dengan gaya yang sama |
| 11 halaman Admin Provinsi di 375px | Tidak ada scroll horizontal (dashboard tanpa filter, dengan filter, dan filter kosong; daftar dan detail laporan; Pengajuan; Pilih Pegawai; Pelacakan dan detailnya; Regulasi; Chat Box). Antrean tampil sebagai kartu bertumpuk |
| Mode gelap 1440px dan 375px | Semua kartu terbaca |
| Tim JF | Menu dan dashboard sama seperti tahap 2A; `/api/satker/angka-kredit` mendapat 403 |
| Pegawai Andi, Super Admin | Menu dan dashboard sama seperti sebelumnya |

## Catatan untuk tahap berikutnya

- **Belum ada verifikasi tingkat provinsi.** Tombol "Verifikasi" di mockup diterjemahkan menjadi "Lihat" (K9). Kalau nanti provinsi harus ikut memverifikasi, itu perubahan state machine dan hak akses tersendiri.
- **Usulan provinsi yang diajukan admin lain** muncul di antrean tetapi tidak bisa dibuka, karena Pelacakan hanya untuk usulan sendiri. Di seed hanya ada satu admin per provinsi, jadi kasus ini belum terlihat.
- **Nama satker** diambil dari `unitKerja` pegawai. Akun demo memakai nama dari fake directory, misalnya "BPS Provinsi Contoh" dan "BPS Kabupaten Contoh".
- **Prettier harus dijalankan dari root.** Kalau dijalankan dari folder `frontend`, `sijabfu.css` ikut diformat ulang.
- Tahap berikutnya: Super Admin. Menu review laporan dan Tabulasi untuk Super Admin juga perlu ditambahkan di tahap itu.

## Daftar file

**Backend baru:** `src/laporan-angka-kredit/satker-angka-kredit.controller.ts`.

**Backend diubah:**
- Aplikasi:
  - `src/dashboard/dashboard.service.ts`, `src/dashboard/dashboard.controller.ts`
  - `src/laporan-angka-kredit/laporan-angka-kredit.service.ts`, `src/laporan-angka-kredit/laporan-angka-kredit.module.ts`
- Data: `prisma/seed-data.ts`
- Test: `test/dashboard.spec.ts`, `test/laporan-angka-kredit.spec.ts`, `test/roles.spec.ts`, `test/seed.spec.ts`

**Frontend baru:** `src/components/DashboardJfFilter.vue`, `src/components/DashboardRingkasan.vue`, `src/components/DashboardTracking.vue`.

**Frontend diubah:**
- Dashboard: `src/components/DashboardSatker.vue` (ditulis ulang), `src/components/DashboardTimJf.vue` (memakai komponen bersama), `src/pages/DashboardPage.vue`
- Halaman laporan: `src/pages/LaporanAngkaKreditPage.vue`, `src/pages/LaporanAngkaKreditDetailPage.vue`
- API: `src/api/dashboard.ts`, `src/api/laporan-angka-kredit.ts`
- Layout dan routing: `src/layouts/AppLayout.vue`, `src/layouts/menus.ts`, `src/router/index.ts`
- Gaya: `src/assets/sijabfu.css` (blok `.tj-*` bersama, 23 baris)
- Test: `src/layouts/layout.spec.ts`, `src/pages/dashboard-pages.spec.ts`, `src/pages/laporan-ak-pages.spec.ts`

**Dokumen:**
- `docs/PRD.md` (3.2, 3.3, FR-SATKER-5/15)
- `README.md`
- `docs/LAPORAN_TAHAP_2B.md`
- `docs/img/tahap-2b-*.jpg` (6 screenshot)

Dua file mockup Anda di `docs/img/` (`modul jf admin prov.png` dan `modul jf admin prov.+filterpng.png`) tidak saya ubah dan belum masuk git.
