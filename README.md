# SIJABFU (Vue + NestJS)

Local prototype of the BPS RI portal for Jabatan Fungsional competency-exam proposals. The specification is [docs/PRD.md](docs/PRD.md).

**Status:** Phase 0 (scaffold). There is no login or feature yet.

## Requirements

- Node.js 22.14.0 or newer, npm 11.5.2
- Windows 11 (developed with PowerShell)

## Run it

```powershell
npm install
npm run db:migrate
npm run dev
```

- App: http://127.0.0.1:5173
- API: http://127.0.0.1:3000/api (the app reaches it through the Vite proxy at `/api`)

Settings are optional for now and use the defaults in [backend/.env.example](backend/.env.example). To change one, copy that file to `backend/.env`, which is gitignored.

If `npm install` fails with `ECONNRESET`, download over one connection and reuse the cache:

```powershell
npm install --maxsockets=1 --prefer-offline
```

## Commands (from the root)

| Command              | What it does                                        |
| -------------------- | --------------------------------------------------- |
| `npm run dev`        | Starts the API and the Vue app, both with reload    |
| `npm run build`      | Type-checks and builds both                         |
| `npm run lint`       | ESLint, type check and Prettier check               |
| `npm run format`     | Applies Prettier                                    |
| `npm test`           | Jest and Supertest (backend), Vitest (frontend)     |
| `npm run db:migrate` | Applies the migrations to the local SQLite database |

Backend tests use their own temporary SQLite file, never `backend/dev.db`.

## Versions

Direct dependencies are pinned to exact versions, all stable releases that support Node 22.14.0.

| Area     | Packages                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------- |
| Backend  | NestJS 11.2.12 (CLI 11.0.24), Prisma 7.10.1 with `@prisma/adapter-better-sqlite3` 7.10.1, rxjs 7.8.2 |
| Frontend | Vue 3.5.46, Vue Router 4.6.5, Pinia 4.1.0, Vite 8.4.1                                                |
| Tests    | Jest 30.5.2, ts-jest 29.4.15, Supertest 7.3.2, Vitest 5.1.2, Vue Test Utils 2.4.11, jsdom 29.1.1     |
| Tooling  | TypeScript 5.9.3, ESLint 10.16.0, typescript-eslint 8.74.0, Prettier 3.10.1, npm-run-all2 8.0.4      |

Held back on purpose. Check before upgrading:

- **NestJS 11, not 12:** CLI 12 pulls in packages that need Node 22.22.3, and Nest 12 is ESM-only.
- **TypeScript 5.9.3:** the version Nest CLI 11 uses. `ts-jest` and `typescript-eslint` do not support TypeScript 7.
- **Prisma 7.10.1:** the npm `latest` tag of `prisma` is an 8.0 release candidate that needs Node 22.18.
- **Vue Router 4, jsdom 29, npm-run-all2 8, Vue Test Utils 2.4:** newer releases, or packages they pull in, need a newer Node.
