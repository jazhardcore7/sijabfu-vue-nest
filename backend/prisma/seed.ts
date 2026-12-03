import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hash } from 'argon2';
import { BERKAS_PERSYARATAN, type StatusKey } from '../src/common/domain';
import { isProduction, loadEnv, storageRoot } from '../src/config/env';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createPrismaClient } from '../src/prisma/create-client';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import { placeholderPdf } from './placeholder-pdf';
import { BUDI_NIP, DEMO_ACCOUNTS, REGULASI_AWAL } from './seed-data';

/** Demo data (PRD 6.3). Adds what is missing; existing rows and their passwords stay as they are. */
export async function seed(prisma: PrismaClient): Promise<void> {
  if (isProduction()) throw new Error('Akun demo tidak dibuat di environment production.');

  for (const account of DEMO_ACCOUNTS) {
    const person = FAKE_DIRECTORY.find((p) => p.nip === account.nip);
    if (!person) throw new Error(`Demo account ${account.nip} is not in the fake directory.`);
    if (await prisma.user.findUnique({ where: { nip: account.nip } })) continue;

    const { name, email, jabatan, unitKerja } = person;
    await prisma.user.create({
      data: {
        ...account,
        name,
        email,
        jabatan,
        unitKerja,
        // Random and never shown: sign in through the fake SSO, or run seed:accounts
        passwordHash: await hash(randomBytes(32).toString('base64url')),
      },
    });
  }

  for (const regulasi of REGULASI_AWAL) {
    const exists = await prisma.regulasi.findFirst({ where: { nomor: regulasi.nomor } });
    if (!exists) await prisma.regulasi.create({ data: regulasi });
  }

  await seedUsulanBudi(prisma);
}

async function seedUsulanBudi(prisma: PrismaClient): Promise<void> {
  const budi = await prisma.user.findUniqueOrThrow({ where: { nip: BUDI_NIP } });
  if (await prisma.usulan.findFirst({ where: { userId: budi.id } })) return;

  const files = Object.entries(BERKAS_PERSYARATAN).map(([key, label]) => {
    const content = placeholderPdf(label);
    const filePath = `usulan/seed/${randomUUID()}.pdf`;
    const target = join(storageRoot(), filePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    return {
      jenisPersyaratan: key,
      filePath,
      originalName: `dummy-${key}.pdf`,
      mime: 'application/pdf',
      size: content.length,
    };
  });

  await prisma.usulan.create({
    data: {
      userId: budi.id,
      submittedById: budi.id,
      namaLengkap: budi.name,
      nip: budi.nip,
      email: budi.email,
      jabatanFungsional: 'Statistisi',
      jenisUsulan: 'Uji Kompetensi Kenaikan Jenjang',
      nomorSurat: '001/BPS/XI/2026',
      halSurat: 'Permohonan Uji Kompetensi Kenaikan Jenjang',
      satuanKerja: 'BPS RI Pusat',
      statusKey: 'verifikasi' satisfies StatusKey,
      submittedAt: new Date(),
      catatan: 'Berkas lengkap. Sedang menunggu verifikasi kelayakan kuota oleh Tim Pembinaan JF.',
      berkas: { create: files },
    },
  });
}

async function main(): Promise<void> {
  loadEnv();
  const prisma = createPrismaClient();
  try {
    await seed(prisma);
    console.log('Data demo siap.');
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
