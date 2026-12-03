# SIJABFU (Vue + NestJS)

Local prototype of the BPS RI portal for Jabatan Fungsional competency-exam proposals. The specification is [docs/PRD.md](docs/PRD.md).

**Status:** all phases of the PRD are built (0 to 10). Login, roles, menus, layout and theme work. A pegawai can fill in and send a proposal with its eight PDF files, sync with the fake SIMPEG, fix and resend it, and follow it on Pelacakan Status. Tim JF and Super Admin can check each file and decide MS or TMS on Verifikasi, and issue the surat and upload the sertifikat on Monitoring; Super Admin can roll a status back. An Admin Satker can pick a pegawai of their province, submit, fix and resend proposals for them, and follow their own submissions. Every role can search, preview and download regulations; Tim JF and Super Admin upload, edit and delete them on Kelola Regulasi. Tim Kerja shows the team with profiles. Pegawai and Admin Satker write to the team on Chat Box, and staff answer on Messenger; both ask for new messages every 5 seconds, and the chat menu items show the unread count. Status changes and messages send in-app notifications to the bell, and each role has its own dashboard. A Super Admin changes role, satker and active flag on Daftar User, and updates the users from the fake SSO directory on Sinkronisasi Data SSO.

## Requirements

- Node.js 22.14.0 or newer, npm 11.5.2
- Windows 11 (developed with PowerShell)

## Run it

```powershell
npm install
npm run db:setup
npm run dev
```

- App: http://127.0.0.1:5173
- API: http://127.0.0.1:3000/api (the app reaches it through the Vite proxy at `/api`)

`npm run db:setup` creates `backend/.env` with a random `SESSION_SECRET` (if the file is missing), applies the migrations and adds the demo data. It can run again safely: existing rows and passwords stay. The settings are explained in [backend/.env.example](backend/.env.example). To start over, stop the app, delete `backend/dev.db` and `backend/storage`, and run it again.

## Sign in

1. Open the app and choose **LOGIN SSO**.
2. Type the NIP of a demo account on the simulation page. No password is needed. The accounts are listed in [backend/prisma/seed-data.ts](backend/prisma/seed-data.ts), with their names in [backend/src/sso/fake-directory.ts](backend/src/sso/fake-directory.ts). All data is fictional.

For NIP and password login, run `npm run seed:accounts`. It sets new random passwords and writes them to `docs/AKUN_UJI.md`, which is gitignored. Both seed commands are refused when `NODE_ENV=production`.

If `npm install` fails with `ECONNRESET`, download over one connection and reuse the cache:

```powershell
npm install --maxsockets=1 --prefer-offline
```

## Commands (from the root)

| Command                 | What it does                                                              |
| ----------------------- | ------------------------------------------------------------------------- |
| `npm run dev`           | Starts the API and the Vue app, both with reload                          |
| `npm run build`         | Type-checks and builds both                                               |
| `npm run lint`          | ESLint, type check and Prettier check                                     |
| `npm run format`        | Applies Prettier                                                          |
| `npm test`              | Jest and Supertest (backend), Vitest (frontend)                           |
| `npm run db:setup`      | Creates `backend/.env`, migrates and seeds the local SQLite database      |
| `npm run db:migrate`    | Generates the Prisma client and applies the migrations                    |
| `npm run seed:accounts` | New random passwords for the demo accounts, written to `docs/AKUN_UJI.md` |

`backend/test/roles.spec.ts` holds the role-by-route matrix and fails when an API route is missing from it. Backend tests use their own temporary SQLite files and upload folders, never `backend/dev.db`. After a change to `schema.prisma`, run `npx prisma migrate dev` and then `npx prisma generate` in `backend`; Prisma 7 no longer generates the client by itself.

SQLite runs on one connection, so other queries wait while a `$transaction` is open ([sqlite-adapter.ts](backend/src/prisma/sqlite-adapter.ts)). Inside a transaction use only `tx`; a query on the client itself waits until the transaction times out.

Uploaded files are in `backend/storage/private` under random names. Only `GET /api/files/:type/:id` (proposals, after checking who asks) and `GET /api/regulasi/:id/file` (regulations, for every signed-in user) serve them. `UsulanFormService`, `MonitoringController` and `RegulasiService` write new files before the database change, remove them when it fails, and delete replaced files after the commit. A deleted regulation keeps its row (`deletedAt`) and its file, but no route returns them.

## Versions

Direct dependencies are pinned to exact versions, all stable releases that support Node 22.14.0.

| Area     | Packages                                                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend  | NestJS 11.2.12 (CLI 11.0.24), Prisma 7.10.1 with `@prisma/adapter-better-sqlite3` 7.10.1, express-session 1.19.0, multer 2.5.0, argon2 0.45.2, @nestjs/throttler 6.8.0, helmet 8.3.0, class-validator 0.15.1, class-transformer 0.5.1, rxjs 7.8.2 |
| Frontend | Vue 3.5.46, Vue Router 4.6.5, Pinia 4.1.0, Vite 8.4.1                                                                                                                                                                                             |
| Tests    | Jest 30.5.2, ts-jest 29.4.15, Supertest 7.3.2, Vitest 5.1.2, Vue Test Utils 2.4.11, jsdom 29.1.1                                                                                                                                                  |
| Tooling  | TypeScript 5.9.3, ESLint 10.16.0, typescript-eslint 8.74.0, Prettier 3.10.1, npm-run-all2 8.0.4, ts-node 10.9.2 (seed scripts)                                                                                                                    |

Held back on purpose. Check before upgrading:

- **NestJS 11, not 12:** CLI 12 pulls in packages that need Node 22.22.3, and Nest 12 is ESM-only.
- **TypeScript 5.9.3:** the version Nest CLI 11 uses. `ts-jest` and `typescript-eslint` do not support TypeScript 7.
- **multer 2.5.0:** the version `@nestjs/platform-express` 11.2.12 uses. Upgrade them together.
- **Prisma 7.10.1:** the npm `latest` tag of `prisma` is an 8.0 release candidate that needs Node 22.18.
- **Vue Router 4, jsdom 29, npm-run-all2 8, Vue Test Utils 2.4:** newer releases, or packages they pull in, need a newer Node.
