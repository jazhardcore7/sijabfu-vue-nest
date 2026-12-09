# Laporan Tahap 3: Revamp UI Super Admin dan Role Pimpinan

9 Desember 2026, branch `revamp-super-admin-tahap-3` (dibuat dari `main` di `d349b7c`, commit "UI revamp stage 2B"). Belum di-commit dan belum di-push.

Tahap 3, tahap terakhir revamp UI semua role. Cakupannya role `super_admin`: menu baru, dashboard yang sama dengan Tim JF, Tambah User sebagai pengganti Sinkronisasi Data SSO, revamp Daftar User, role baru `pimpinan` (hanya baca), dan data dummy tambahan. Rujukannya mockup dashboard Super Admin.

## Ringkasan

| Pemeriksaan | Hasil |
|---|---|
| `npm run lint` (ESLint, type check, Prettier) | Lulus |
| `npm run build` (backend dan frontend) | Lulus |
| Test backend (Jest, Supertest) | 555 dari 555 lulus (sebelumnya 538) |
| Test frontend (Vitest) | 178 dari 178 lulus (sebelumnya 172) |
| `npm run db:setup` dari database kosong | Bersih: 100 akun (20 per role untuk 5 role), 50 usulan, tabel `SsoSyncLog` tidak ada. Dijalankan dua kali tanpa data ganda |
| Migrasi dibandingkan dengan schema (`prisma migrate diff`) | Tidak ada selisih |
| Cek di browser: Super Admin, Pimpinan, Tim JF, Admin Provinsi, Pegawai Andi | Semua skenario sesuai, lihat bagian "Verifikasi di browser" |
| Lebar 375px dan 1440px, mode terang dan gelap | Tidak ada scroll horizontal di 8 tampilan Super Admin dan 4 halaman Pimpinan |

## Keputusan yang disetujui

| Kode | Keputusan |
|---|---|
| K16 | Kartu Pengguna (Super Admin, Tim JF, Pimpinan) berisi Pegawai, Admin Provinsi, Admin JF, Pimpinan, sesuai mockup. Baris Super Admin dihapus |
| K17 | Untuk Pimpinan, Perlu Perhatian tampil tanpa "Buka" dan "Lihat semua" |
| K18 | Monitoring untuk Pimpinan hanya baca: tanpa "Verifikasi Berkas", form tetapkan/selesaikan, rollback, dan link surat/sertifikat. `POST` Monitoring tetap untuk tim_jf dan super_admin. Pimpinan bukan staf (`isStaff` tidak berubah) |
| K19 | Super Admin dan Pimpinan memakai `DashboardService.timJf()` dengan respons `type: 'tim_jf'`. Tombol tambah dan link Verifikasi diatur di frontend menurut role |
| K20 | Tabel `SsoSyncLog` dan relasi `User.ssoSyncLogs` dihapus lewat migrasi `20261209010000_drop_sso_sync_log`. Role `pimpinan` tidak memerlukan migrasi karena `role` bertipe String |
| K21 | `DUMMY_ACCOUNTS` dipindah ke `backend/src/sso/dummy-accounts.ts`, karena kode `src/` tidak boleh mengimpor dari `prisma/`. `seed-data.ts` mengekspor ulang. `FAKE_DIRECTORY` berisi 10 orang demo dan 91 akun dummy (101) |
| K22 | Form Tambah User memakai `ModalDialog` yang sudah ada. Tombol dashboard membuka `/admin/users?tambah=admin_satker` |
| K23 | Pesan login lokal untuk Pimpinan sama dengan staf ("Dashboard Admin Pembinaan JF") |
| K24 | Kode dashboard staf lama di backend dihapus: `staff()`, `StaffDashboard`, `perJenis()`, `usersPerRole()`, query `ssoSyncLog` |
| — | Penghapusan file dan test di daftar "Dihapus" di bawah |

## Yang dikerjakan

### 1. Menu dan header

| Role | Menu |
|---|---|
| Super Admin | Dashboard, Monitoring Progress UKOM, Tabulasi, Regulasi (Kelola Regulasi), Daftar User |
| Pimpinan | Dashboard, Monitoring Progress UKOM, Tabulasi, Regulasi (halaman baca) |

- Super Admin tidak punya menu Pelaporan Angka Kredit dan Chat Box. Akses server ke review laporan dan Messenger tidak berubah.
- Badge header "Super Admin" tetap memakai warna amber (`--c-warning`). Badge "Pimpinan" memakai warna teal (`--s-selesai`). `ROLE_LABELS` hanya ditambah `pimpinan: 'Pimpinan'`.
- Ikon baru: `user-plus`.

### 2. Sinkronisasi Data SSO dihapus

Menu, route `/admin/sso-sync`, halaman, kartu dashboard, controller dan service backend, model log, serta test-nya dihapus. `/admin/sso-sync` sekarang berakhir di halaman 404, dan `GET`/`POST /api/admin/sso-sync` menjawab 404.

Login SSO (`auth/`, `sso/`, halaman Simulasi SSO) tidak berubah. `SsoProvider.directory()` tetap ada meski tidak dipakai lagi (lihat "Sisa pekerjaan").

### 3. Dashboard Super Admin

Super Admin memakai `DashboardTimJf.vue` tanpa duplikasi kode. Isinya sama dengan dashboard Tim JF: sapaan dan tagline, filter JF di `?jf=`, ringkasan donut dan Alur Usulan, Tracking Progress Usulan, Perlu Perhatian, Tren 12 bulan, dan Pengguna. Perbedaannya hanya tombol "Tambah Admin Provinsi" di kartu Pengguna. "Buka" dan "Lihat semua" membuka Verifikasi.

![Dashboard Super Admin, bagian atas](img/tahap-3-dashboard-atas.jpg)

![Dashboard Super Admin, Perlu Perhatian, Tren, dan Pengguna](img/tahap-3-dashboard-bawah.jpg)

![Dashboard Super Admin, mode gelap](img/tahap-3-dashboard-gelap.jpg)

![Dashboard Super Admin, lebar 375px, mode gelap](img/tahap-3-dashboard-375-gelap.jpg)

Kartu Pengguna Tim JF ikut berubah (K16). Selain itu, dashboard Tim JF tidak berubah.

![Dashboard Tim JF dengan baris Pimpinan](img/tahap-3-tim-jf-pengguna.jpg)

`DashboardStaff.vue` beserta grafik dan tabel usulan FR-DASH-4 dihapus.

### 4. Tambah User dan revamp Daftar User

Login SSO tidak pernah membuat akun, jadi Tambah User adalah satu-satunya cara mendaftarkan user baru.

**Endpoint** `POST /api/admin/users`, hanya `super_admin` (role lain 403):

| Field | Validasi |
|---|---|
| `nip` | Wajib, 18 digit, unik ("NIP sudah terdaftar.") |
| `name` | Wajib, maks. 255 |
| `email` | Wajib, email valid, maks. 255, unik ("Email sudah dipakai user lain.") |
| `role` | pegawai, admin_satker, tim_jf, super_admin, atau pimpinan |
| `jabatan`, `unitKerja` | Opsional, maks. 255; kosong disimpan sebagai `null` |
| `satkerTipe`, `satkerKode`, `provinsiKode` | Dibaca dengan `resolveSatker` (kode mengisi tipe dan provinsi), lalu dicek dengan aturan FR-SATKER-3 yang sama dengan ubah user |

Aturan satker tambahan untuk akun baru:
- Admin Provinsi wajib punya satker Provinsi atau Kabupaten/Kota beserta provinsinya.
- Satker Provinsi atau Kabupaten/Kota wajib punya kode.
- Pusat memakai kode `0000`, dan `0000` hanya untuk Pusat.
- Pegawai boleh Pusat atau tanpa satker.

Penyimpanan:
- Akun aktif dengan password acak argon2 yang tidak pernah ditampilkan.
- Cek NIP dan email ada di dalam transaksi. Kalau tetap bentrok di database (P2002), server menjawab 422 di field yang sama.
- Error memakai format field yang sama dengan form lain, jadi pesan muncul di bawah field.

**Halaman Daftar User:**
- Judul dengan tombol "Tambah User" di kanan.
- Kolom nama dengan avatar inisial. Role tampil sebagai badge dengan nama pendek seperti di header ("Admin JF", "Admin Provinsi").
- Form ubah role, satker, dan status tidak berubah.
- Dialog "Tambah User" berisi NIP, role, nama, email, jabatan, unit kerja, tipe satker, kode satker, dan provinsi, dengan catatan bahwa akun masuk lewat SSO dan tidak ada password.
- Dari dashboard, `?tambah=admin_satker` membuka dialog berjudul "Tambah Admin Provinsi" dengan role sudah terpilih. Menutup dialog menghapus `?tambah` dari URL.

![Daftar User setelah akun baru ditambahkan](img/tahap-3-daftar-user.jpg)

![Tambah Admin Provinsi, satker wajib ditolak server](img/tahap-3-tambah-admin-provinsi.jpg)

![Akun baru login lewat SSO simulasi](img/tahap-3-akun-baru-login.jpg)

### 5. Role Pimpinan

| Fitur | Server | Tampilan |
|---|---|---|
| Dashboard | 200, bentuk tim_jf | Tanpa "Buka", "Lihat semua", dan "Tambah Admin Provinsi" |
| Monitoring | `GET` 200; `POST tetapkan/selesaikan/rollback` 403 | Kartu tanpa panel aksi dan link berkas; deskripsi halaman "Pantau progres setiap pegawai." |
| Tabulasi dan Ekspor CSV | 200 | Sama seperti Tim JF |
| Regulasi (`/regulasi`) | 200 | Halaman baca |
| Kelola Regulasi, Verifikasi, review laporan, Daftar User, Tambah User, pengajuan, pelacakan, satker, chat, messenger, berkas usulan | 403 | Router mengarah ke 403 |
| Tim Kerja, Alur Layanan, notifikasi | Seperti sebelumnya (semua user login) | Tanpa item menu, tanpa tombol chat |

`@Roles` untuk Monitoring dipasang di level method `GET`, sehingga semua `POST` tetap memakai `@Roles('tim_jf', 'super_admin')` di level class. PRD 3.1, 3.2, 3.3, FR-DASH-4/4a/5, FR-USR-2/3, 6.1, 6.3, dan daftar route sudah diperbarui, begitu juga README.

![Dashboard Pimpinan](img/tahap-3-pimpinan-dashboard.jpg)

![Monitoring untuk Pimpinan, hanya baca](img/tahap-3-pimpinan-monitoring.jpg)

### 6. Halaman Super Admin lain

Monitoring, Tabulasi, Kelola Regulasi, dan Verifikasi (daftar dan detail) dicek di browser sebagai Super Admin. Tampilannya sudah sesuai dan tidak ada scroll horizontal di 375px, jadi tidak ada perubahan kode di halaman-halaman itu.

## Data dummy

| Perubahan | Isi |
|---|---|
| 20 akun `pimpinan` | Semua Pusat (`0000`): Sekretaris Utama, 5 Deputi, Inspektur Utama, 5 Kepala Biro, 7 Direktur, dan Kepala Pusdiklat. Nama fiktif, NIP 18 digit dengan pola tanggal lahir, TMT, jenis kelamin, dan urutan, email `@bps.go.id`. Semua unik |
| Total akun | 100 (20 × 5 role). Seed lain tidak berubah: 50 usulan, laporan angka kredit sama |
| `FAKE_DIRECTORY` | 10 orang demo ditambah 91 akun dummy, dengan `ssoId` `fake-sso-0011` sampai `fake-sso-0101`. Data direktori sama dengan data seed, jadi "Sinkron SIMPEG" untuk akun dummy berhasil tanpa mengubah apa pun |
| `seed:accounts` | Menulis 100 baris |

Seed tetap deterministik dan idempotent (kunci NIP). `backend/dev.db` lokal tidak dibuat ulang: `npm run db:setup` menjalankan migrasi drop tabel dan menambah 20 akun Pimpinan. Karena cek di browser, `dev.db` sekarang juga berisi satu akun uji buatan Tambah User (Maya Kartika, Admin Provinsi Jambi, NIP `199306152018022001`), sehingga Admin Provinsi di kartu Pengguna menjadi 21.

## Pengujian

### Test baru

| File | Yang diuji |
|---|---|
| `backend/test/users-create.spec.ts` (15) | Tambah akun aktif dengan password yang tidak bisa dipakai; akun baru login lewat SSO simulasi; satker dari kode seperti `resolveSatker`; pimpinan, tim_jf, dan pegawai tanpa satker Daerah; NIP dan email ganda; validasi field; 5 kasus satker wajib; 403 untuk pegawai, admin_satker, tim_jf, dan pimpinan |
| `backend/test/dashboard.spec.ts` | tim_jf, super_admin, dan pimpinan mendapat dashboard Tim JF dengan dan tanpa filter JF (3 kasus); baris Pengguna dengan Pimpinan dan hanya akun aktif |
| `backend/test/roles.spec.ts` | `pimpinan` di seluruh route matrix; Pimpinan bukan staf dan mendapat 403 untuk aksi Monitoring; `/api/admin/sso-sync` 404; `POST /api/admin/users` masuk matrix |
| `backend/test/seed.spec.ts` | `FAKE_DIRECTORY` 101 orang dengan NIP dan `ssoId` unik, identitas sama dengan akun dummy; Sinkron SIMPEG untuk pegawai dummy dan oleh Admin Provinsi untuk pegawai dummy Daerah |
| `frontend/src/pages/admin-pages.spec.ts` | Tambah User tanpa password, error per field, kirim sekali, daftar dimuat ulang; `?tambah=admin_satker` membuka form dengan role terpilih dan menutupnya menghapus query; badge role |
| `frontend/src/pages/dashboard-pages.spec.ts` | Super Admin: semua kartu, "Tambah Admin Provinsi" ke `/admin/users?tambah=admin_satker`, filter JF, "Lihat semua" ke Verifikasi; Pimpinan: tanpa "Buka", "Lihat semua", dan tombol tambah |
| `frontend/src/pages/staff-pages.spec.ts` | Monitoring Pimpinan tanpa panel aksi, form, rollback, dan link berkas |
| `frontend/src/layouts/layout.spec.ts` | Menu Super Admin baru dan menu Pimpinan; badge "Super Admin" dan "Pimpinan" |
| `frontend/src/router/router.spec.ts` | `/admin/sso-sync` 404; `/monitoring` dan `/tabulasi` untuk Pimpinan; `/laporan-angka-kredit` bukan untuk Pimpinan; baris `/admin/sso-sync` dihapus dari tabel route |

Test yang mengulang semua aktor (`it.each` atas `ACTORS`) otomatis mendapat kasus `pimpinan`, misalnya di `regulasi.spec`, `tim-kerja.spec`, dan `usulan-state-machine.spec`.

### Dihapus (disetujui)

| File | Alasan |
|---|---|
| `backend/test/sso-sync.spec.ts` (8 test) | Fitur sinkron SSO dihapus |
| `frontend/src/pages/admin-pages.spec.ts`, "Sinkronisasi Data SSO" (2 test) | Halaman dihapus |
| `backend/test/dashboard.spec.ts`, "Staff" (3 test FR-DASH-4/5) | Dashboard staf dan kartu SSO dihapus |
| `frontend/src/pages/dashboard-pages.spec.ts`, "Staff dashboard" (3 test) | Sama |

### Perubahan angka dan assertion pada test lama

| Test | Sebelum | Sesudah | Alasan |
|---|---|---|---|
| `seed.spec`: jumlah akun, NIP unik, email unik | 80 | 100 | 20 akun Pimpinan |
| `seed.spec`: akun per role | [20, 20, 20, 20] | [20, 20, 20, 20, 20] | Role baru |
| `seed.spec`: `FAKE_DIRECTORY` | 10, dua tanpa kode satker | 101, tiga tanpa kode satker | Akun dummy masuk direktori |
| `seed.spec`: `seed:accounts` | 80 baris, timeout 180 dtk | 100 baris, timeout 240 dtk | 100 hash dan 100 verifikasi argon2 |
| `dashboard.spec` dan `dashboard-pages.spec`: Pengguna | Baris Super Admin, tanpa Pimpinan | Baris Pimpinan, tanpa Super Admin | K16 |
| `dashboard.spec`: tipe dashboard Super Admin | `staf` | `tim_jf` | K19 |
| `layout.spec`: menu Super Admin | Dengan Sinkronisasi Data SSO | Menu baru | Tahap 3 |
| `chat-pages.spec`: tombol "Chat dengan Tim Pembinaan" | Ada untuk semua selain staf | Ada hanya untuk pegawai dan Admin Satker | Pimpinan bukan staf tetapi juga tidak punya chat; aturan halaman tidak berubah |

Tidak ada assertion yang dilemahkan.

## Verifikasi di browser

Preview `sijabfu-dev` dengan `backend/dev.db` yang sudah dimigrasi.

| Skenario | Hasil |
|---|---|
| Super Admin, dashboard 1440px terang | Mirip mockup: 73% (35 dari 48), Alur Usulan, 5 satker, 8 usulan tertunda, tren dengan puncak November, Pengguna 20/20/20/20, tombol "Tambah Admin Provinsi" |
| Filter JF Statistisi | URL `?jf=Statistisi`; 58%, 6 usulan tertunda; Pengguna tetap sama; tombol tambah tetap ada |
| "Buka" dan "Lihat semua" | Membuka `/verifikasi/33` (Pemeriksaan Berkas Budi) dan `/verifikasi` (48 usulan) |
| Tambah Admin Provinsi | Dialog dengan role Admin Satuan Kerja Provinsi. Tanpa kode satker, server menolak dengan pesan di field. Dengan kode `1500`, akun Maya Kartika tersimpan sebagai Admin Provinsi Jambi, daftar menjadi 101 user, dan `?tambah` hilang dari URL |
| Akun baru login | Logout, "LOGIN SSO", ketik NIP `199306152018022001`: masuk ke dashboard Admin Provinsi Jambi |
| Pimpinan (Ir. Haryanto Wibisono) | Menu 4 item, badge "Pimpinan", dashboard tanpa link Verifikasi dan tanpa tombol tambah, Monitoring tanpa panel aksi, Tabulasi dan ekspor CSV (`text/csv`), Regulasi tanpa tombol kelola |
| Pimpinan ke route lain | `/verifikasi`, `/admin/users`, `/laporan-angka-kredit` berakhir di 403. API: dashboard, monitoring, tabulasi, ekspor, regulasi 200; admin/regulasi, verifikasi, laporan, users, tambah user, chat, messenger, pengajuan, rollback, tetapkan, berkas surat 403 |
| Tim JF | Dashboard sama seperti 2A, Pengguna dengan baris Pimpinan |
| Admin Provinsi Jawa Barat | Dashboard sama seperti 2B (76%, 13 dari 17, 2 berkas antrean) |
| Pegawai Andi | Dashboard sama seperti tahap 1 (Verifikasi, 62,5, 3 aktivitas, banner laporan) |
| Sinkron SIMPEG akun dummy | Dewi Lestari di Pengajuan: "Data berhasil disinkronkan dengan SIMPEG/SIASN." |
| Super Admin di 375px | Tidak ada scroll horizontal di dashboard, Monitoring, Tabulasi, Kelola Regulasi, Verifikasi (daftar dan detail), Daftar User, dan dialog Tambah User |
| Pimpinan di 375px, mode gelap | Tidak ada scroll horizontal di dashboard, Monitoring, Tabulasi, Regulasi |
| Mode gelap 1440px dan 375px | Dashboard dan Daftar User terbaca dengan token gelap |

## Sisa pekerjaan setelah semua role

**Kelas CSS tak terpakai** di `frontend/src/assets/sijabfu.css` (tidak ditemukan di file `.vue`/`.ts`; sebagian sisa dashboard staf dan dashboard lama):
- Dashboard staf dan kartu SSO: `hero-section`, `hero-inner`, `hero-text`, `hero-title`, `hero-desc`, `staff-hero`, `dash-btn-sync`, `dash-grid`, `dash-grid--spaced`, `dash-span-2`, `dash-chart`, `dash-chart-head`, `dash-chart-title`, `dash-chart-total`, `dash-bar-row`, `dash-bar-label`, `dash-bar-track`, `dash-bar-fill`, `dash-bar-value`, `dash-kv`, `dash-section-title`, `dash-alert`, `dash-tracker`.
- Kartu tautan lama: `akses-cepat`, `akses-cepat-title`, `link-items-list`, `link-item-row`, `link-item-text`.
- Lainnya: `card-desc`, `cell-clip`, `cell-link`, `cell-muted`, `cell-wrap`, `col-no`, `section-title`, `slot-placeholder`, `text-danger`, `usulan-section`.
- `alert--info` muncul di daftar tetapi dipakai secara dinamis oleh `AppAlert` (`alert--${type}`), jadi jangan dihapus.

**Data dan penamaan:**
- **Tahun dummy tetap 2026.** Laporan angka kredit, usulan historis, dan batas notifikasi "sudah dibaca" (`READ_BEFORE`) memakai 2026. Mulai 2027, banner laporan tampil untuk semua pegawai dan tren 12 bulan menjadi kosong di awal.
- **Nama satker "Contoh".** Akun demo dari fake directory memakai "BPS Provinsi Contoh", "BPS Kabupaten Contoh", "BPS Provinsi Contoh Lain", dan nama "Contoh Pegawai Fiktif …". Nama itu tampil di Tracking, Perlu Perhatian, dan Monitoring. Tidak diubah karena NIP dan nama akun demo dikunci test.
- **Nama satker Daerah** masih diambil dari `unitKerja` pegawai karena belum ada tabel satker.

**Lain-lain yang saya temukan:**
- `SsoProvider.directory()` dan `FakeSsoProvider.directory()` tidak dipakai lagi setelah sinkron SSO dihapus. Dibiarkan karena `sso/` diminta tidak berubah.
- Akun yang dibuat lewat Tambah User tidak ada di fake directory, jadi "Sinkron SIMPEG" untuk akun itu menjawab "NIP tidak ditemukan". Ini perilaku driver fake, bukan bug, tetapi bisa membingungkan saat demo.
- Akun dummy yang login lewat SSO simulasi sekarang mendapat `ssoId` (`fake-sso-0011` dan seterusnya), karena NIP-nya ada di direktori.
- Nama pendek role ada di dua tempat: `SHORT_BADGE` di `AppLayout.vue` dan `ROLE_BADGE` di `DaftarUserPage.vue`. Bisa disatukan.
- Form ubah user di tabel Daftar User (`UserForm.vue`) masih berupa deretan select kecil di dalam sel. Di 375px tabel bisa digeser, tetapi form ini masih yang paling padat di aplikasi.
- Komponen dan kelas dashboard bersama masih bernama Tim JF (`DashboardTimJf.vue`, `.tj-*`, `data-section="dashboard-tim-jf"`, `type: 'tim_jf'`), padahal dipakai tiga role.
- Pimpinan bisa membuka `/tim-kerja` dan `/alur-layanan` lewat URL (tanpa item menu), seperti role lain. Pimpinan tidak menerima notifikasi apa pun karena dispatcher hanya mengirim ke tim_jf dan pihak usulan.
- `DashboardService.perBulan()` masih punya parameter default `where = {}` yang sekarang selalu diisi.
- Prettier harus dijalankan dari root, seperti di tahap sebelumnya.
- `backend/dev.db` lokal berisi akun uji Maya Kartika dari verifikasi browser. Hapus akun itu atau buat ulang `dev.db` dengan `npm run db:setup` dari kosong kalau tidak diperlukan.

## Daftar file

**Backend baru:**
- `src/sso/dummy-accounts.ts` (dipindah dari `prisma/seed-data.ts`, ditambah 20 Pimpinan)
- `prisma/migrations/20261209010000_drop_sso_sync_log/migration.sql`
- `test/users-create.spec.ts`

**Backend diubah:**
- Prisma: `prisma/schema.prisma`, `prisma/seed-data.ts`
- Aplikasi: `src/common/domain.ts`, `src/auth/auth.controller.ts`, `src/dashboard/dashboard.controller.ts`, `src/dashboard/dashboard.service.ts`, `src/sso/fake-directory.ts`, `src/tabulasi/tabulasi.controller.ts`, `src/usulan/monitoring.controller.ts`, `src/users/user.dto.ts`, `src/users/users.controller.ts`, `src/users/users.module.ts`, `src/users/users.service.ts`
- Test: `test/dashboard.spec.ts`, `test/roles.spec.ts`, `test/seed.spec.ts`, `test/support/app.ts`

**Backend dihapus:** `src/users/sso-sync.controller.ts`, `src/users/sso-sync.service.ts`, `test/sso-sync.spec.ts`.

**Frontend baru:** `src/components/UserCreateForm.vue`.

**Frontend diubah:**
- Layout dan routing: `src/layouts/menus.ts`, `src/router/index.ts`, `src/stores/auth.ts`
- Halaman dan komponen: `src/pages/DashboardPage.vue`, `src/pages/DaftarUserPage.vue`, `src/pages/MonitoringPage.vue`, `src/components/DashboardTimJf.vue`, `src/components/MonitoringCard.vue`, `src/components/icons.ts`
- API: `src/api/dashboard.ts`, `src/api/users.ts`
- Gaya: `src/assets/sijabfu.css` (badge Pimpinan, kartu Monitoring hanya baca)
- Test: `src/test/app.ts`, `src/layouts/layout.spec.ts`, `src/router/router.spec.ts`, `src/pages/admin-pages.spec.ts`, `src/pages/dashboard-pages.spec.ts`, `src/pages/staff-pages.spec.ts`, `src/pages/chat-pages.spec.ts`

**Frontend dihapus:** `src/pages/SsoSyncPage.vue`, `src/components/SsoSyncCard.vue`, `src/components/SsoSyncButton.vue`, `src/components/DashboardStaff.vue`, `src/components/BarChart.vue`, `src/components/staff-links.ts`.

**Dokumen:**
- `docs/PRD.md` (3.1, 3.2, 3.3, FR-DASH-4/4a/5, 5.9, FR-USR-2/3, 6.1, 6.3, API, route)
- `README.md`
- `docs/LAPORAN_TAHAP_3.md`
- `docs/img/tahap-3-*.jpg` (10 screenshot)

File mockup Anda di `docs/img/` (`modul jf superadmin .png` dan dua mockup Admin Provinsi) tidak saya ubah dan belum masuk git.
