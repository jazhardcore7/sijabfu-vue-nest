# SIJABFU — Product Requirements Document (Vue + NestJS rebuild)

*Version 1.0, 3 December 2026. Audience: a coding agent (Claude Code) working in a new, empty project folder.*

*Source of truth for behaviour: the Laravel app in `D:\career\Sijabfu\sijabfu` (branch `main`, commit `d8fc17e`, plus its uncommitted demo-account changes). This document was written from its code and docs. In this document `LEGACY/` means that folder. It is **read-only reference**.*

---

## 1. Overview

SIJABFU ("SIGMA JF") is the BPS RI portal for functional-position (Jabatan Fungsional, JF) competency-exam (UKOM) proposals. Employees (or a provincial work-unit admin on their behalf) submit a proposal with eight PDF documents. The JF guidance team verifies it (MS = meets requirements, TMS = does not), issues a proposal letter, and uploads the UKOM certificate. The app also holds regulations, team profiles, chat, notifications and dashboards.

The project is a **prototype for demos**. It is not deployed and holds no production data.

### 1.1 Goals

- G1. Feature parity with the Laravel app, rebuilt with **Vue 3** and **NestJS** in TypeScript.
- G2. Every access rule enforced on the server.
- G3. A proposal lifecycle that only changes through one state machine, with an audit log.
- G4. The same Indonesian UI, labels and visual design.
- G5. Runs locally on Windows with seeded demo data.

### 1.2 Non-goals

- The UKOM exam itself (it happens outside the system).
- Real SSO or SIMPEG/SIASN integration (adapters with a `fake` driver only).
- Migrating data from the Laravel database.
- WebSockets, a mobile app, public registration, email, deployment and CI/CD.
- New features or a redesign.

### 1.3 Differences from the Laravel app

| Dropped | Reason |
|---|---|
| Integer `form_usulan.status`, `progress_berkas` table | Legacy, replaced by `statusKey` |
| `link_berkas` and `link_usulan` pasted links (FR-PU-7) | Only existed for old records; the database starts empty |
| Redirects `/admin`, `/form-usulan`, `/progress-berkas`, `/uji-kompetensi` | No old bookmarks to keep |
| Old data backfills (`admin` → `tim_jf`, `satker_tipe`, `submitted_by`; FR-SATKER-20) | Fresh database |

| Changed (defaults; see section 13) | |
|---|---|
| The proposed pegawai cannot open files of an Admin Satker's unsent draft | The Laravel policy allows it by direct URL, although the draft is hidden in the UI |
| The staff dashboard proposal table is paginated (15) | The Laravel version loads every row |
| Dates are stored in UTC and shown in `Asia/Jakarta` | The Laravel app displays UTC |

---

## 2. Technology and structure

| Layer | Choice |
|---|---|
| Language | TypeScript, `strict` mode, both sides |
| Runtime | Node.js 22 (22.14.0 and npm 11.5.2 are installed) |
| Frontend | Vue 3 (Composition API, `<script setup>`), Vite, Vue Router, Pinia |
| Styling | The existing `sijabfu.css` design system, copied over. No UI kit, no Tailwind |
| Backend | NestJS (current stable major), REST JSON under `/api` |
| ORM and database | Prisma with SQLite. If a newer Prisma major needs a different setup, say so before choosing |
| Auth | Server-side sessions in the database, httpOnly cookie, CSRF token |
| Passwords | argon2 (or bcrypt if argon2 will not build on Windows) |
| Validation | `class-validator` / `class-transformer` with a global whitelist `ValidationPipe` |
| Uploads and limits | Multer; `@nestjs/throttler`; `helmet` |
| Tests | Jest + Supertest (backend), Vitest + Vue Test Utils (frontend) |
| Package manager | npm workspaces |

```
sijabfu-vue-nest/
├── backend/
│   ├── prisma/            schema, migrations, seed
│   ├── src/
│   │   ├── auth/ users/ usulan/ files/ regulasi/ chat/
│   │   ├── notifications/ dashboard/ tim-kerja/ sso/ simpeg/
│   │   └── common/        guards, policies, filters, pipes
│   ├── storage/private/   uploaded files (gitignored, never served statically)
│   └── test/
├── frontend/
│   └── src/  (api/ components/ layouts/ pages/ router/ stores/ assets/)
├── docs/PRD.md
└── package.json           workspaces; `npm run dev` starts both
```

In development Vite proxies `/api` to NestJS, so the browser sees one origin.

Environment variables (`backend/.env.example`, no real secrets):

| Name | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite file |
| `SESSION_SECRET` | none, required | Generated locally |
| `SSO_DRIVER`, `SIMPEG_DRIVER` | `fake` | Any other value shows `Driver "<name>" belum dikonfigurasi.` The `fake` driver is refused when `NODE_ENV=production` |
| `AUTH_LOCAL_ENABLED` | true unless production | NIP and password login |

---

## 3. Roles and access

### 3.1 Roles

| Key | Label | Notes |
|---|---|---|
| `pegawai` | Pegawai | Rights depend on `satkerTipe` |
| `admin_satker` | Admin Satuan Kerja Provinsi | **Not staff** |
| `tim_jf` | Tim Pembinaan JF | Staff |
| `super_admin` | Super Admin | Staff, plus users (Tambah User), rollback |
| `pimpinan` | Pimpinan | **Not staff**. Read-only (UI revamp, stage 3) |

"Staff" means `tim_jf` or `super_admin`. A pegawai is **Pusat** (`satkerTipe = pusat`), **Daerah** (`provinsi` or `kabkota`), or **without satker** (`null`).

### 3.2 Permission matrix

| Feature | Pegawai Pusat | Pegawai Daerah / no satker | Admin Satker | Tim JF | Super Admin | Pimpinan |
|---|---|---|---|---|---|---|
| Dashboard | own | own, no "Ajukan usulan" | own province (read-only) | team-wide | team-wide + "Tambah Admin Provinsi" | team-wide, no links to Verifikasi |
| Pengajuan Usulan | own, one active | 403 (exception FR-SATKER-6) | for pegawai in scope | 403 | 403 | 403 |
| Pelacakan Status | own | own, read-only | own submitted (list and detail) | 403 | 403 | 403 |
| Pelaporan Angka Kredit | own | own | own province, read-only | 403 | 403 | 403 |
| Review laporan angka kredit | 403 | 403 | 403 | yes | yes | 403 |
| Tabulasi and CSV export | 403 | 403 | 403 | yes | yes | yes |
| Usulan files | own, unlock rules | own, unlock rules | own submitted, unlock rules | all | all | 403 |
| Verifikasi | 403 | 403 | 403 | yes | yes | 403 |
| Monitoring | 403 | 403 | 403 | yes | yes | list only (`GET`) |
| Rollback | no | no | no | no | yes | no |
| Regulasi view, preview, download | yes | yes | yes | yes | yes | yes |
| Regulasi manage | 403 | 403 | 403 | yes | yes | 403 |
| Tim Kerja, Alur Layanan | yes | yes | yes | yes | yes | yes (no menu item) |
| Chat Box (own thread) | yes | yes | yes | 403 | 403 | 403 |
| Messenger (all threads) | 403 | 403 | 403 | yes | yes | 403 |
| Daftar User, Tambah User | 403 | 403 | 403 | 403 | yes | 403 |

Guests get 401 from the API and are sent to `/login` by the router. The full route-by-actor matrix is in `LEGACY/tests/Feature/Satker/RoleRouteMatrixTest.php` and must be ported as an API test.

### 3.3 Sidebar menus (exact labels)

- **Pegawai:** Dashboard, Pengajuan Usulan, Pelacakan Status, Pelaporan Angka Kredit, Regulasi, Tim Kerja, Chat Box. "Pengajuan Usulan" only when the user may submit.
- **Admin Satker** (UI revamp, stage 2B): Dashboard, Pengajuan Usulan, Pelacakan Status, Pelaporan Angka Kredit, Regulasi, Chat Box. Tim Kerja has no menu item (the page stays). The header badge reads "Admin Provinsi".
- **Tim JF** (UI revamp, stage 2A): Dashboard, Monitoring Progress UKOM, Pelaporan Angka Kredit, Tabulasi, Regulasi, Chat Box. Verifikasi has no menu item; it opens from the dashboard (Perlu Perhatian) and from Monitoring. The header badge reads "Admin JF".
- **Super Admin** (UI revamp, stage 3): Dashboard, Monitoring Progress UKOM, Tabulasi, Regulasi (Kelola Regulasi), Daftar User. Verifikasi opens from the dashboard and Monitoring. The server also lets Super Admin use Messenger and the review of the yearly reports, without menu items. The header badge reads "Super Admin".
- **Pimpinan** (UI revamp, stage 3): Dashboard, Monitoring Progress UKOM (no actions), Tabulasi, Regulasi (reading page). The header badge reads "Pimpinan".

Chat menu items show an unread badge.

---

## 4. Proposal lifecycle

`statusKey` is `null` while a proposal is a draft.

| Key | Label | Meaning |
|---|---|---|
| `null` | Draf | Saved, not sent. Not shown in staff lists or charts |
| `verifikasi` | Verifikasi | Waiting for review |
| `perbaikan` | Perbaikan | TMS; the submitter fixes it |
| `disetujui` | Disetujui (MS) | Meets requirements |
| `ditetapkan` | Ditetapkan | Proposal letter issued |
| `selesai` | Selesai | UKOM certificate uploaded |

| Action | From → to | Who | Requires | Sets |
|---|---|---|---|---|
| `submit` | draft → verifikasi | submitter | all 8 files | `submittedAt` |
| `decide` MS | verifikasi → disetujui | staff | | `hasilVerifikasi=ms`, `verifiedBy`, `verifiedAt`; `catatan` if given |
| `decide` TMS | verifikasi → perbaikan | staff | `catatan` or ≥1 file flagged `perlu_perbaikan` | `hasilVerifikasi=tms`, `verifiedBy`, `verifiedAt`; `catatan` if given |
| `resubmit` | perbaikan → verifikasi | submitter | all 8 files | `submittedAt` |
| `issueSurat` | disetujui → ditetapkan | staff | surat PDF | `suratUsulanPath` |
| `complete` | ditetapkan → selesai | staff | sertifikat PDF; `hasilUkom` optional | `sertifikatPath`, `hasilUkom` |
| `rollback` | any → an earlier status | Super Admin | reason | `statusKey` only |

Rules:

- **Submitter** = `submittedBy`, and the actor is either the pegawai who owns the proposal or an Admin Satker.
- Rollback ranks: verifikasi and perbaikan = 1, disetujui = 2, ditetapkan = 3, selesai = 4. The target rank must be lower than the current rank.
- Every transition runs in one transaction, updates only if the current status still equals the expected one, and writes one `UsulanStatusLog` (actor, from, to, catatan). For `issueSurat`, `complete` and `rollback` the note is stored in the log only.
- A disallowed transition returns **422** and changes nothing. A wrong actor gets **403**.
- Notifications are sent after the transaction commits.
- All of this lives in one `UsulanStateMachine` service. Nothing else writes `statusKey`.

Reference: `LEGACY/app/Services/UsulanStateMachine.php`.

---

## 5. Functional requirements

IDs match the Laravel project, so `LEGACY/tests/Feature/**` can be read as the detailed specification. `LEGACY/tests/Feature/Phase9/DefinitionOfDoneTest.php` maps IDs to tests. Copy Indonesian messages and labels exactly from the Laravel source.

### 5.1 Authentication

| ID | Requirement |
|---|---|
| FR-AUTH-1 | "LOGIN SSO" goes through an `SsoProvider` adapter with a random `state` kept in the session. The `fake` driver shows a local simulation page where a NIP is typed. The user is matched by NIP; unknown NIP or inactive user is refused and no account is created. A missing `ssoId` is filled on first login |
| FR-AUTH-2 | No credentials are hardcoded or auto-filled in the frontend |
| FR-AUTH-3 | NIP and password login only when `AUTH_LOCAL_ENABLED`; the form is hidden and the endpoint refuses otherwise |
| FR-AUTH-4 | Login and SSO callback: 5 attempts per minute per NIP and IP, then 429 |
| FR-RBAC-1..3 | Role guards on every route; object-level policies for usulan, berkas, threads and files; staff cannot submit usulan |

Sessions last 120 minutes. The session ID is regenerated on login and destroyed on logout. A deactivated user is signed out on the next request.

### 5.2 Layout, theme, dashboards

| ID | Requirement |
|---|---|
| FR-DASH-1 | One layout: sidebar, navbar with breadcrumb and date/time, notification bell, theme toggle, profile menu with level badge, logout. Sidebar is a drawer on narrow screens; Esc and outside click close menus |
| FR-DASH-2 | Menus per section 3.3 |
| FR-DASH-3 | **Pegawai** (UI revamp, stage 1): greeting with name, jabatan and unit kerja; "Lacak Status" and, only if allowed, "Ajukan Usulan"; "Posisi Usulan Saya" for the latest submitted proposal (jenis, status badge, 4-stage stepper with perbaikan as a condition of Verifikasi, catatan, next step, link to Pelacakan Status) with separate empty states for Pusat and Daerah; "Angka Kredit Saya" (value, synced from Harmonis, last update); "Aktivitas Terakhir" (5 latest status changes of own proposals); a warning with "Lapor Sekarang" while this year's angka kredit report is not sent. Notifications stay in the bell |
| FR-DASH-4a | **Tim JF** (UI revamp, stage 2A): greeting; JF filter in the address that every card but Pengguna follows; share of proposals selesai and a stacked bar per status; the 5 satkers with the most proposals; Perlu Perhatian (verifikasi and perbaikan, waiting longest first, 4 rows, links to Verifikasi); proposals sent per month for the last 12 months; Pengguna: active accounts of Pegawai, Admin Provinsi, Admin JF and Pimpinan (stage 3). Drafts are not counted |
| FR-DASH-4 | **Super Admin** (UI revamp, stage 3): the dashboard of FR-DASH-4a, from the same API answer, plus "Tambah Admin Provinsi" in Pengguna, which opens Tambah User with role Admin Satker. The old staff dashboard (link cards, proposal table, bar charts) is gone |
| FR-DASH-5 | **Pimpinan** (stage 3): the dashboard of FR-DASH-4a without "Buka" and "Lihat semua" in Perlu Perhatian, and without "Tambah Admin Provinsi". The SSO sync card is gone with the sync |
| FR-SATKER-5, 15 | **Admin Satker** (UI revamp, stage 2B): the whole province, by the current satker of the proposed pegawai, whoever submitted; read-only. Greeting with the province; JF filter in the address that every card follows; share selesai and flow per status; Antrean Verifikasi (proposals in verifikasi and yearly reports waiting for Tim JF, oldest first, 5 rows; only own submissions open in Pelacakan); tracking per kabupaten/kota; Pegawai di Wilayah (pegawai in scope, latest proposal status, "Belum Lapor AK", "Ajukan Usulan" when allowed). Warning if `provinsiKode` is empty. Editing stays limited to `submittedBy` = self (FR-SATKER-11, 12) |
| FR-DASH-6 | Light/dark theme on `data-theme`, default from `prefers-color-scheme`, saved in `localStorage` key `sijabfu-theme`, applied before first paint |

Charts are plain CSS bars (no chart library). Alur Layanan is a static six-step page; copy it from `LEGACY/app/Http/Controllers/PortalController.php`. The staff links are in `AdminController.php`.

### 5.3 Pengajuan Usulan (pegawai)

| ID | Requirement |
|---|---|
| FR-PU-1 | "Sinkron Data" updates name, jabatan, unit kerja and satker from the SIMPEG adapter (empty values never overwrite; NIP and role never change) and prefills Satuan Kerja. On failure show a warning; the form keeps working |
| FR-PU-2 | Fields: `nomorSurat` (max 200), `halSurat` (max 300), `satuanKerja` (max 200, prefilled from unit kerja), `jabatanFungsional` (the 33 values), `jenisUsulan` (the 4 values). Name, NIP and email come from the server; posted values are ignored |
| FR-PU-3 | Eight upload slots (section 6.2), PDF only, max 5 MB each, private storage, random file names. Replacing a file clears that file's review mark and note and deletes the old file |
| FR-PU-4 | "Simpan" saves partial work. "Kirim Usulan" works only on a draft with all eight files and otherwise lists the missing ones |
| FR-PU-5 | In `perbaikan`: banner with catatan, flagged files highlighted with notes, "Simpan" and "Kirim Ulang". In other submitted states the page is read-only with file preview and download |
| FR-PU-6 | The **active** proposal is the pegawai's latest one that is not `selesai`, drafts included. Only one per proposed pegawai, whoever submits. A proposal submitted by an Admin Satker is read-only for the pegawai |

Jabatan and jenis lists: `LEGACY/app/Models/FormUsulan.php`.

### 5.4 Pelacakan Status

| ID | Requirement |
|---|---|
| FR-PS-1 | Latest submitted proposal. Four-stage tracker: "Verifikasi (Perbaikan)", "Disetujui (MS/TMS)", "Ditetapkan", "Selesai"; progress 0, 25, 50, 100%. Timeline from the log with date, actor, actor role and catatan |
| FR-PS-2 | In `perbaikan`: banner with catatan and flagged files |
| FR-PS-3 | Show MS or TMS from `hasilVerifikasi` |
| FR-PS-4 | Surat preview and download at `ditetapkan` and `selesai` |
| FR-PS-5 | Sertifikat preview and download at `selesai`; show `hasilUkom` |
| FR-PS-6 | Files only through an authorized endpoint; inline for preview, attachment for download; `application/pdf` and `nosniff`. Missing file: 404 "Dokumen belum diunggah." Download names: the original name for berkas, `surat-usulan-{nip}.pdf`, `sertifikat-ukom-{nip}.pdf` |

Staff may open any file. Others must be the proposed pegawai or the submitter, with the surat and sertifikat unlock rules above. "Diajukan oleh" shows "Mandiri" for self-submission, otherwise name and role label. Empty states differ for: own unsent draft, nothing yet but may submit, and nothing yet and cannot submit.

### 5.5 Verifikasi Berkas (staff)

| ID | Requirement |
|---|---|
| FR-VB-1 | Submitted proposals, newest `submittedAt` first, 15 per page; filters status, NIP/name search, satker type, province |
| FR-VB-2 | Detail: data, "Diajukan oleh", every file with preview and download, status history. Drafts return 404 |
| FR-VB-3 | Per file: "Sesuai", "Perlu perbaikan" or unset, with a note (max 1000). Only in `verifikasi` |
| FR-VB-4 | Decision MS or TMS with catatan (max 1000); TMS needs a reason (section 4) |
| FR-VB-5 | Decisions only in `verifikasi` |

### 5.6 Monitoring Progress UKOM (staff)

| ID | Requirement |
|---|---|
| FR-MON-1 | Clickable counts per status (they follow the satker and province filters), list with the same filters as Verifikasi, 15 per page, "Diajukan oleh" |
| FR-MON-2, 3 | Changes only through the state machine; every change logged |
| FR-MON-4 | "Tetapkan" uploads the surat; "Selesaikan" uploads the sertifikat with optional `hasilUkom` (max 1000). PDF, max 5 MB. A rejected transition stores no file |
| FR-MON-5 | Super Admin rollback with target status and reason (max 1000) |

### 5.7 Regulasi

| ID | Requirement |
|---|---|
| FR-REG-1 | All roles: grouped by category in this order: Peraturan Kepala BPS, Peraturan MenPAN-RB, Peraturan BKN; sorted by year (newest first) then number; search title or number; category filter buttons; disclaimer box; preview and download |
| FR-REG-2 | Staff: paginated (15) management with create (judul max 300, kategori, nomor max 200, tahun 1945 to next year, PDF max 10 MB), edit with optional file replacement, soft delete with confirmation |
| FR-REG-3 | Seeded records without a file show "File belum tersedia" |

Download name is the regulation number reduced to letters, digits and hyphens, plus `.pdf`.

### 5.8 Tim Kerja and chat

| ID | Requirement |
|---|---|
| FR-TK-1 | List and profile from active `tim_jf` users (name, NIP, jabatan, bidang, kontak or email, initials avatar), member count, static contact card. "Chat dengan Tim Pembinaan" for pegawai and Admin Satker |
| FR-CHAT-1 | Each pegawai and Admin Satker owns one thread, created by their first message. Polling every 5 seconds with `?after={id}` |
| FR-CHAT-2, 3 | Messenger: shared staff inbox of threads with messages, latest first, with owner role label and unread count. Staff reply but do not start threads |
| FR-CHAT-4 | Max 2000 characters with a counter; text only (never `v-html`); 30 messages per minute per user |
| FR-SATKER-17 | Admin Satker cannot open other threads or Messenger |

Read state: staff messages become read when the owner opens or polls the thread; owner messages become read for the whole team when any staff member opens it.

### 5.9 Users (Super Admin)

| ID | Requirement |
|---|---|
| FR-USR-1 | List (15, by name); search name, NIP, email; filter role, satker type (including "Satker belum diisi"), province. Change role, active flag and satker fields. A Super Admin cannot demote or deactivate themselves, and the last active Super Admin cannot be demoted or deactivated |
| FR-SATKER-3 | Admin Satker needs `provinsi` or `kabkota` and a province. Provinsi and kabkota need a province. `satkerKode` is 4 digits and starts with the province code. `pusat` clears the province |
| FR-USR-2 | **Tambah User** (stage 3, replaces the SSO sync): the only way to register a user, because SSO login never creates one. Fields: NIP (18 digits, unique), name, email (unique), role, jabatan, unit kerja, satker type, code and province. Satker fields are read with `resolveSatker` (FR-SATKER-4) and checked as in FR-SATKER-3; Admin Satker and pegawai Daerah need a satker, a Daerah satker needs its code, Pusat has code `0000`. The account is active with an unusable random password and signs in through SSO with its NIP. Super Admin only |
| FR-USR-3 | `fake` SSO and SIMPEG drivers read one fictional directory: the demo people and every dummy account (stage 3) |
| FR-SATKER-4 | Satker resolution: a 4-digit kode `0000` = pusat, `xx00` = provinsi, otherwise kabkota; province = first two digits; an explicit type wins; empty values never clear stored values |

Reference: `LEGACY/app/Support/Satker.php`, `app/Services/SsoSyncService.php`, `SimpegSyncService.php`. Province codes: `LEGACY/config/sijabfu.php`.

### 5.10 Admin Satuan Kerja Provinsi

| ID | Requirement |
|---|---|
| FR-SATKER-1 | Role exists and is not staff |
| FR-SATKER-6 | Pegawai Daerah and pegawai without satker get 403 on all Pengajuan actions (separate messages for the two). Exception: they may finish an active proposal they submitted themselves |
| FR-SATKER-7 | Pegawai Pusat submit as in 5.3 |
| FR-SATKER-8 | Pick a pegawai **in scope**: role `pegawai`, active, Daerah, same province as the Admin. Search by name or NIP, 15 per page, by name; pegawai with an active proposal cannot be picked. `userId` = pegawai, `submittedBy` = Admin; identity from the pegawai's row |
| FR-SATKER-9 | Many proposals in parallel, one active per pegawai ("Pegawai ini sudah memiliki usulan aktif."), checked inside the creating transaction |
| FR-SATKER-10 | SIMPEG sync for a pegawai in scope. If the sync moves the pegawai out of scope, say so and return to the picker |
| FR-SATKER-11, 12 | The Admin sees, edits and resubmits only proposals with `submittedBy` = self, files included. Editing only in draft or `perbaikan` |
| FR-SATKER-13 | Pegawai Daerah tracking is read-only |
| FR-SATKER-14 | Own proposal list (all, filter status including draft, search, 15, recently updated first) and tracker list (submitted only, newest sent first) with detail |
| FR-SATKER-18 | "Diajukan oleh" on Verifikasi, Monitoring and the staff table; satker and province filters on Verifikasi and Monitoring use the proposed pegawai's **current** satker |

### 5.11 Notifications

| ID | Requirement |
|---|---|
| FR-NOT-1 | In-app notifications. Bell with unread count (99+ cap), 10 latest, "Tandai semua dibaca". Opening one marks it read and navigates to an internal path. Users only access their own |
| FR-SATKER-16 | Status changes (`decide`, `issueSurat`, `complete`, `rollback`) notify the proposed pegawai and the submitter, once each |

| Event | Recipients | Links to |
|---|---|---|
| submit, resubmit | active `tim_jf` users | Verifikasi detail |
| status change | pegawai | Pelacakan Status (Pengajuan if their own proposal needs fixing) |
| status change | Admin Satker submitter | its tracker detail (edit page when `perbaikan`) |
| chat from owner | active `tim_jf` users | Messenger thread |
| chat from staff | thread owner | Chat Box |

Copy titles and texts from `LEGACY/app/Notifications/`.

---

## 6. Data model

### 6.1 Tables

SQLite: store enum-like values as strings backed by TypeScript union types.

| Model | Fields |
|---|---|
| `User` | id, nip (unique, ≤25), ssoId (unique, nullable), name, email (unique), passwordHash, role (default `pegawai`), isActive (default true), jabatan, unitKerja, bidang, fotoPath, kontak, satkerTipe, satkerKode, provinsiKode, timestamps |
| `Usulan` | id, userId (proposed pegawai), submittedById, namaLengkap, nip, email, jabatanFungsional, jenisUsulan, nomorSurat, halSurat, satuanKerja, statusKey (nullable), hasilVerifikasi (`ms`, `tms`), catatan, verifiedById, verifiedAt, suratUsulanPath, sertifikatPath, hasilUkom, submittedAt, timestamps |
| `UsulanBerkas` | id, usulanId (cascade), jenisPersyaratan, filePath, originalName (≤255), mime, size, pemeriksaan (`sesuai`, `perlu_perbaikan`, null), catatan, timestamps. Unique (usulanId, jenisPersyaratan) |
| `UsulanStatusLog` | id, usulanId (cascade), actorId, fromStatus, toStatus, catatan, createdAt |
| `Regulasi` | id, judul, kategori, nomor, tahun, filePath (nullable), uploadedById, deletedAt, timestamps |
| `ChatThread` | id, ownerId (unique), lastMessageAt, timestamps |
| `ChatMessage` | id, threadId (cascade), senderId, body, readAt, createdAt |
| `Notification` | id, userId, kategori, event, judul, pesan, url, data (JSON string), readAt, createdAt |
| `Session` | as required by the session store |

Index `statusKey`, `userId`, `submittedById`, `satkerTipe`, `provinsiKode`, `lastMessageAt`.

### 6.2 Required documents (slot keys)

| Key | Label |
|---|---|
| `sk_cpns_pns` | SK CPNS / PNS |
| `ijazah_transkrip` | Ijazah dan Transkrip Nilai |
| `skp` | Penilaian Kinerja Pegawai (SKP) 2 Tahun Terakhir |
| `identitas` | KTP / Kartu Identitas Pegawai BPS |
| `surat_rekomendasi` | Surat Rekomendasi Pimpinan Unit Kerja |
| `sertifikat_pelatihan` | Sertifikat Pelatihan JF Relevan |
| `pas_foto` | Pas Foto Formal Terbaru 4x6 |
| `dupak` | DUPAK / Bukti Capaian Angka Kredit Terakhir |

### 6.3 Seed data (development and test only)

Port from `LEGACY/database/seeders/` and `LEGACY/config/sijabfu_fake.php`:

- 9 demo accounts: 1 `tim_jf`, 1 `super_admin`, 3 pegawai pusat (Budi, Siti, Andi), 1 Admin Satker (province 32), 2 pegawai daerah in province 32, 1 in province 33.
- UI revamp stage 1: 71 fictional dummy accounts (now in `backend/src/sso/dummy-accounts.ts`), 20 per role in total: 8 pegawai Pusat, 11 Daerah, 1 without satker; one Admin Satker in each of 20 provinces; Tim JF and Super Admin in Pusat. 18 proposals over every status with lawful status logs and notifications, angka kredit for 18 pegawai, yearly reports (2025 for 15, 2026 for 10).
- UI revamp stage 3: 20 `pimpinan` accounts in Pusat, so 100 accounts in total (20 for each of the 5 roles).
- The fake directory: the 10 demo people and the 91 dummy accounts (101). Three have no satker code: Siti Rahmawati, "Contoh Pegawai Tanpa Satker" and the dummy pegawai without satker.
- Budi has one proposal in `verifikasi`. Siti has none. Andi has one in `verifikasi` after a TMS and a resubmit, and no 2026 report.
- The regulations in `LEGACY/database/migrations/2026_11_26_000001_seed_regulasi_awal.php`, without files.

Seeded passwords are random and never printed; log in through the fake SSO. Add a script `npm run seed:accounts` that sets new random passwords and writes them to a gitignored `docs/AKUN_UJI.md` (as `LEGACY/app/Console/Commands/AkunUjiCommand.php` does). Refuse both in production.

---

## 7. API

All under `/api`, JSON unless noted. Errors: `{ message, errors? }` with 401, 403, 404, 422, 429. Lists return `{ data, meta: { page, perPage, total } }`. Validation messages are in Indonesian.

| Area | Endpoints |
|---|---|
| Auth | `GET auth/csrf`, `GET auth/config`, `GET auth/me`, `POST auth/login`, `POST auth/logout`, `GET auth/sso/redirect`, `GET auth/sso/callback` |
| Pengajuan (pegawai) | `GET pengajuan`, `POST pengajuan` (multipart, `aksi=simpan\|kirim`), `POST pengajuan/kirim-ulang`, `POST pengajuan/sinkron` |
| Pelacakan (pegawai) | `GET pelacakan` |
| Admin Satker | `GET satker/pegawai`, `GET satker/pegawai/:id`, `POST satker/pegawai/:id/sinkron`, `GET\|POST satker/usulan`, `GET\|POST satker/usulan/:id`, `POST satker/usulan/:id/kirim-ulang`, `GET satker/pelacakan`, `GET satker/pelacakan/:id` |
| Verifikasi | `GET verifikasi`, `GET verifikasi/:id`, `PUT verifikasi/:id/pemeriksaan`, `POST verifikasi/:id/keputusan` |
| Monitoring | `GET monitoring`, `POST monitoring/:id/tetapkan`, `POST monitoring/:id/selesaikan`, `POST monitoring/:id/rollback` |
| Files | `GET files/:type/:id?mode=preview\|download` (`type`: berkas, surat, sertifikat) |
| Regulasi | `GET regulasi`, `GET regulasi/:id/file?mode=`, `GET\|POST admin/regulasi`, `PUT\|DELETE admin/regulasi/:id` |
| Tim Kerja | `GET tim-kerja`, `GET tim-kerja/:id` |
| Chat | `GET\|POST chat`, `GET messenger`, `GET\|POST messenger/:threadId`, `GET chat/unread-count` |
| Notifications | `GET notifications`, `POST notifications/:id/read`, `POST notifications/read-all` |
| Dashboard | `GET dashboard` (shape depends on role) |
| Admin | `GET\|POST admin/users`, `PATCH admin/users/:id` |

Throttles: login 5/min per NIP and IP; uploads (pengajuan, satker usulan, monitoring, regulasi) 20/min per user; chat 30/min per user.

---

## 8. Frontend

Routes: `/login`, `/sso-simulasi`, `/dashboard`, `/alur-layanan`, `/pengajuan`, `/pelacakan-status`, `/satker/pengajuan`, `/satker/pengajuan/pilih-pegawai`, `/satker/pengajuan/baru/:pegawaiId`, `/satker/pengajuan/:id`, `/satker/pelacakan`, `/satker/pelacakan/:id`, `/verifikasi`, `/verifikasi/:id`, `/monitoring`, `/regulasi`, `/admin/regulasi`, `/tim-kerja`, `/tim-kerja/:id`, `/chat`, `/messenger`, `/messenger/:threadId`, `/admin/users`, `/laporan-angka-kredit`, `/laporan-angka-kredit/:id`, `/tabulasi`, `/pelaporan-angka-kredit`, `/satker/angka-kredit`, `/satker/angka-kredit/:id`, plus 403 and 404 pages. `/admin/sso-sync` is gone (stage 3). Route guards mirror section 3 but are a convenience only.

Design:

- Copy `LEGACY/public/css/sijabfu.css` and `LEGACY/public/images/`. Keep class names so the styling applies. Font: Plus Jakarta Sans.
- Port the Blade components in `LEGACY/resources/views/components/` to Vue: Alert, EmptyState, Field, Icon, Modal, StatusBadge, Tracker.
- Share one submission form between pegawai and Admin Satker, one tracker detail, and one conversation component.
- Use the page markup in `LEGACY/resources/views/` as the layout reference. Rationale and contrast values: `LEGACY/docs/UI_REVAMP_PLAN.md`.
- Every page has loading, empty and error states. Filters and page numbers live in the URL. Submit buttons prevent double sends.
- Works at 375 px and 1440 px, in both themes, with keyboard access (WCAG AA).

---

## 9. Non-functional requirements

- **Security:** CSRF protection on every state-changing request; httpOnly, SameSite=Lax cookie (Secure in production); whitelist validation; authorization checked in the backend for every object; uploads checked by extension, MIME type and the `%PDF-` header, with size limits; files stored outside any static directory under random names; no stack traces or password hashes in responses.
- **Integrity:** transactions for transitions and proposal creation; delete replaced files only after commit; delete newly stored files if the operation fails.
- **Language:** UI and messages in Indonesian. Code identifiers may follow the domain terms used here.
- **Quality:** ESLint, Prettier and type checks pass; no `any` without a reason.

---

## 10. Testing

- At least one backend test per FR ID, with the ID in the test name.
- State machine unit tests covering every allowed and refused transition.
- The role-by-route matrix of section 3.2 as an API test.
- One end-to-end API test: submit → TMS → fix → resubmit → MS → surat → download → sertifikat → selesai → download. A second one for the Admin Satker path.
- Frontend tests for route guards, menus per role, the submission form and chat rendering (HTML shown as text).
- Tests use a separate SQLite file and a temporary upload directory.

---

## 11. Delivery phases

Each phase ends with the app running, build, lint and tests passing, one commit, a short report, and a stop.

| Phase | Scope | Done when |
|---|---|---|
| 0. Scaffold | Workspaces, NestJS, Vue, Prisma, proxy, lint, test runners, `.env.example`, `.gitignore` | `npm run dev`, `build`, `lint`, `test` work from the root |
| 1. Foundation | Schema, seed, sessions, CSRF, fake SSO and local login, guards, layout, sidebar per role, theme | Each demo account signs in and sees only its menus; FR-AUTH, FR-RBAC-1, FR-DASH-1, 2, 6, FR-SATKER-1 |
| 2. Lifecycle | State machine, status log, notification interface (no UI) | Section 4 fully unit-tested |
| 3. Pengajuan and Pelacakan | Uploads, private files, SIMPEG sync, tracker (pegawai) | FR-PU, FR-PS, FR-SATKER-6, 7, 13 |
| 4. Verifikasi and Monitoring | Review, decisions, letters, certificates, rollback | FR-VB, FR-MON, FR-SATKER-18; the full-flow test passes |
| 5. Admin Satker | Picker, forms, lists, tracker | FR-SATKER-8 to 12, 14 |
| 6. Regulasi | List and management | FR-REG |
| 7. Tim Kerja and chat | Profiles, chat, messenger | FR-TK, FR-CHAT, FR-SATKER-17 |
| 8. Notifications and dashboards | Bell, all dashboards, Alur Layanan | FR-NOT-1, FR-DASH-3 to 5, FR-SATKER-5, 15, 16 |
| 9. Users | Daftar User, Tambah User (stage 3; the SSO sync was removed) | FR-USR, FR-SATKER-3, 4 |
| 10. Parity and hardening | Route matrix, page-by-page comparison with Laravel, README | Section 12 |

---

## 12. Definition of done

- Every FR in section 5 works and has a test.
- The permission matrix is asserted.
- Both end-to-end tests pass; a fresh clone runs with `npm install`, a migrate and seed step, and `npm run dev`, all documented in the README.
- Pages were compared with the Laravel app in both themes at mobile and desktop widths.
- Nothing in `LEGACY/` was modified.

---

## 13. Open questions and assumptions

Use the default and list the question in the phase report. Do not invent other answers.

| # | Question | Default |
|---|---|---|
| 1 | Real SSO and SIMPEG/SIASN protocol, endpoints, fields | Adapters with `fake` drivers only |
| 2 | Final list of required documents | The eight in 6.2 |
| 3 | Super Admin scope | Everything staff can, plus users and rollback (the sync was removed in stage 3) |
| 4 | First real Super Admin NIP | Keep the demo placeholder |
| 5 | File types and sizes | PDF only; 5 MB for proposal files, 10 MB for regulations |
| 6 | After resubmit or rollback the old MS/TMS result, notes and files stay stored | Keep this Laravel behaviour |
| 7 | May the proposed pegawai open files of an Admin Satker's unsent draft? | No |
| 8 | Rollback from `selesai` when the pegawai already has a newer active proposal | Refuse with 422 (Laravel does not check) |
| 9 | Placeholder content (dummy admin links, hero figures, contact card) | Keep as is |
| 10 | Is this stack accepted by whoever will host it later? | Not a blocker for the prototype |

---

## 14. Reference map

| Topic | Look in `LEGACY/` |
|---|---|
| Routes and middleware | `routes/web.php`, `bootstrap/app.php`, `app/Providers/AppServiceProvider.php` |
| Rules | `app/Services/`, `app/Policies/`, `app/Models/` |
| Controllers and messages | `app/Http/Controllers/` |
| Screens | `resources/views/` |
| Config values | `config/sijabfu.php`, `config/sijabfu_fake.php` |
| Behaviour tests | `tests/Feature/` |
| Background | `docs/SIJABFU — Revision PRD.md`, `docs/CHANGE_REQUEST_ADMIN_SATKER.md`, `docs/Modul alur layanan.pdf` |

`docs/DOKUMENTASI_PROSES_BISNIS_SIJABFU.md` describes an **older** design (Google Forms, two roles). Use it for domain background only. If code, tests and this PRD disagree, stop and ask.

Never open `LEGACY/.env`, `LEGACY/docs/AKUN_UJI.md` or the SQLite database files.
