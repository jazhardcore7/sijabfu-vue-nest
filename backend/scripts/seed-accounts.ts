import { randomInt } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { hash } from 'argon2';
import {
  PROVINSI,
  ROLE_LABELS,
  SATKER_LABELS,
  type Role,
  type SatkerTipe,
} from '../src/common/domain';
import { BACKEND_ROOT, isProduction, loadEnv } from '../src/config/env';
import type { PrismaClient, User } from '../src/generated/prisma/client';
import { createPrismaClient } from '../src/prisma/create-client';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import { DUMMY_ACCOUNTS } from '../prisma/seed-data';

const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const ROLES = Object.keys(ROLE_LABELS);

/**
 * Sets new random passwords on the demo and dummy accounts and writes them to a gitignored Markdown file.
 * Passwords never go to the terminal. Returns the number of accounts updated.
 */
export async function seedAccounts(prisma: PrismaClient, path: string): Promise<number> {
  if (isProduction()) throw new Error('Perintah ini hanya untuk environment local/testing.');

  const users = await prisma.user.findMany({
    where: { nip: { in: [...FAKE_DIRECTORY, ...DUMMY_ACCOUNTS].map((p) => p.nip) } },
  });
  if (users.length === 0) {
    throw new Error('Tidak ada akun demo. Jalankan seeder terlebih dahulu.');
  }
  users.sort(
    (a, b) =>
      ROLES.indexOf(a.role) - ROLES.indexOf(b.role) ||
      (a.satkerTipe ?? 'zz').localeCompare(b.satkerTipe ?? 'zz') ||
      a.name.localeCompare(b.name),
  );

  const rows: string[] = [];
  for (const user of users) {
    const password = Array.from({ length: 16 }, () => CHARS[randomInt(CHARS.length)]).join('');
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hash(password) },
    });
    rows.push(row(user, password));
  }

  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, markdown(rows));
  return users.length;
}

function row(user: User, password: string): string {
  const satker =
    (SATKER_LABELS[user.satkerTipe as SatkerTipe] ?? 'Belum diisi') +
    (user.satkerKode ? ` ${user.satkerKode}` : '') +
    (user.provinsiKode ? ` (Prov. ${PROVINSI[user.provinsiKode] ?? user.provinsiKode})` : '');
  const role = ROLE_LABELS[user.role as Role] + (user.isActive ? '' : ' (nonaktif)');
  return `| ${role} | ${satker} | ${user.name} | \`${user.nip}\` | \`${password}\` |`;
}

function markdown(rows: string[]): string {
  return [
    '# SIJABFU — Akun Uji Lokal',
    '',
    `*Dibuat ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} oleh \`npm run seed:accounts\`. Hanya untuk database lokal. Data fiktif. File ini di-.gitignore: jangan dibagikan atau di-commit.*`,
    '',
    '## Cara masuk',
    '',
    '- **Login NIP + password:** buka `/login`, isi NIP dan password di bawah. Aktif bila `AUTH_LOCAL_ENABLED` bernilai true (default di luar production).',
    '- **LOGIN SSO (driver fake):** klik "LOGIN SSO", lalu ketik NIP di halaman simulasi. Tidak perlu password.',
    '- Password berlaku sampai perintah ini dijalankan lagi atau database dibuat ulang.',
    '',
    '## Akun',
    '',
    '| Role | Satuan kerja | Nama | NIP | Password |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

async function main(): Promise<void> {
  loadEnv();
  const path = resolve(BACKEND_ROOT, '../docs/AKUN_UJI.md');
  const prisma = createPrismaClient();
  try {
    const count = await seedAccounts(prisma, path);
    console.log(
      `${count} akun diperbarui. Daftar ditulis ke ${path} (password tidak ditampilkan di sini).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
