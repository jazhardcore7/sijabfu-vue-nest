import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hash } from 'argon2';
import { BERKAS_PERSYARATAN, type StatusKey } from '../src/common/domain';
import { isProduction, loadEnv, storageRoot } from '../src/config/env';
import type { Prisma, PrismaClient, User, Usulan } from '../src/generated/prisma/client';
import { FAKE_ANGKA_KREDIT } from '../src/harmonis/fake-harmonis.client';
import { NotificationDispatcher } from '../src/notifications/notification-dispatcher';
import type { UsulanEvent } from '../src/notifications/usulan-notifier';
import { createPrismaClient } from '../src/prisma/create-client';
import type { PrismaService } from '../src/prisma/prisma.service';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import { placeholderPdf } from './placeholder-pdf';
import {
  ANGKA_KREDIT_SYNCED_AT,
  BELUM_SINKRON_HARMONIS,
  DEMO_ACCOUNTS,
  DUMMY_ACCOUNTS,
  LAPORAN_AK_DUMMY,
  REGULASI_AWAL,
  USULAN_DUMMY,
  USULAN_HISTORIS,
  type Langkah,
  type UsulanSeed,
} from './seed-data';

/** The state machine transitions the seed replays (usulan-state-machine.ts). */
const TRANSITIONS: Record<Langkah, { event: UsulanEvent; from: StatusKey | null; to: StatusKey }> =
  {
    kirim: { event: 'submit', from: null, to: 'verifikasi' },
    ms: { event: 'decide', from: 'verifikasi', to: 'disetujui' },
    tms: { event: 'decide', from: 'verifikasi', to: 'perbaikan' },
    'kirim-ulang': { event: 'resubmit', from: 'perbaikan', to: 'verifikasi' },
    surat: { event: 'issueSurat', from: 'disetujui', to: 'ditetapkan' },
    sertifikat: { event: 'complete', from: 'ditetapkan', to: 'selesai' },
  };

/** Notifications older than this are read. */
const READ_BEFORE = new Date('2026-12-01T00:00:00+07:00');

/**
 * Demo data (PRD 6.3). Adds what is missing; existing rows and their passwords stay as they are.
 * No random values except the password hash and the time a row is written.
 */
export async function seed(prisma: PrismaClient): Promise<void> {
  if (isProduction()) throw new Error('Akun demo tidak dibuat di environment production.');

  // Random and never shown: sign in through the fake SSO, or run seed:accounts. One hash for every
  // new account, because 80 argon2 hashes take seconds
  let passwordHash: Promise<string> | undefined;
  const password = () => (passwordHash ??= hash(randomBytes(32).toString('base64url')));

  for (const account of DEMO_ACCOUNTS) {
    const person = FAKE_DIRECTORY.find((p) => p.nip === account.nip);
    if (!person) throw new Error(`Demo account ${account.nip} is not in the fake directory.`);
    if (await prisma.user.findUnique({ where: { nip: account.nip } })) continue;

    const { name, email, jabatan, unitKerja } = person;
    await prisma.user.create({
      data: { ...account, name, email, jabatan, unitKerja, passwordHash: await password() },
    });
  }
  for (const account of DUMMY_ACCOUNTS) {
    if (await prisma.user.findUnique({ where: { nip: account.nip } })) continue;
    await prisma.user.create({ data: { ...account, passwordHash: await password() } });
  }

  for (const regulasi of REGULASI_AWAL) {
    const exists = await prisma.regulasi.findFirst({ where: { nomor: regulasi.nomor } });
    if (!exists) await prisma.regulasi.create({ data: regulasi });
  }

  // Finished ones first: the latest proposal of a pegawai is the one with the highest id
  for (const item of USULAN_HISTORIS) await seedUsulan(prisma, item);
  for (const item of USULAN_DUMMY) await seedUsulan(prisma, item);
  await seedAngkaKredit(prisma);
}

async function seedUsulan(prisma: PrismaClient, item: UsulanSeed): Promise<void> {
  const pegawai = await prisma.user.findUniqueOrThrow({ where: { nip: item.nip } });
  const where = { userId: pegawai.id, nomorSurat: item.nomorSurat };
  if (await prisma.usulan.findFirst({ where })) return;

  const submitter = pegawai.satkerTipe === 'pusat' ? pegawai : await adminOf(prisma, pegawai);
  const timJf = await prisma.user.findUniqueOrThrow({ where: { nip: DEMO_ACCOUNTS[0].nip } });
  const folder = `usulan/seed/${pegawai.nip}-${item.nomorSurat.replace(/\W+/g, '-')}`;
  const dibuat = new Date(item.dibuat);

  let usulan = await prisma.usulan.create({
    data: {
      userId: pegawai.id,
      submittedById: submitter.id,
      namaLengkap: pegawai.name,
      nip: pegawai.nip,
      email: pegawai.email,
      jabatanFungsional: item.jabatanFungsional,
      jenisUsulan: item.jenisUsulan,
      nomorSurat: item.nomorSurat,
      halSurat: item.halSurat,
      satuanKerja: pegawai.unitKerja ?? 'BPS RI Pusat',
      statusKey: null,
      catatan: item.catatan ?? null,
      createdAt: dibuat,
      updatedAt: dibuat,
      berkas: {
        create: Object.entries(BERKAS_PERSYARATAN).map(([key, label]) => ({
          jenisPersyaratan: key,
          originalName: `dummy-${key}.pdf`,
          mime: 'application/pdf',
          ...pdf(`${folder}/${key}.pdf`, label),
        })),
      },
    },
  });

  // As the real notifier would, with the time of the step
  const notifier = new NotificationDispatcher(prisma as PrismaService);
  for (const step of item.riwayat) {
    const { event, from, to } = TRANSITIONS[step.langkah];
    if (usulan.statusKey !== from) {
      throw new Error(`Seed ${item.nomorSurat}: ${step.langkah} is not allowed at ${from}.`);
    }
    const at = new Date(step.at);
    const actor = event === 'submit' || event === 'resubmit' ? submitter : timJf;
    const catatan = step.catatan ?? null;

    const changes: Prisma.UsulanUncheckedUpdateInput = { statusKey: to, updatedAt: at };
    if (event === 'submit' || event === 'resubmit') changes.submittedAt = at;
    if (event === 'decide') {
      Object.assign(changes, {
        hasilVerifikasi: step.langkah,
        verifiedById: timJf.id,
        verifiedAt: at,
        ...(catatan === null ? {} : { catatan }),
      });
    }
    if (event === 'issueSurat') {
      changes.suratUsulanPath = pdf(`${folder}/surat-usulan.pdf`, 'Surat Usulan UKOM').filePath;
    }
    if (event === 'complete') {
      changes.sertifikatPath = pdf(`${folder}/sertifikat-ukom.pdf`, 'Sertifikat UKOM').filePath;
      changes.hasilUkom = step.hasilUkom ?? null;
    }

    usulan = await prisma.usulan.update({ where: { id: usulan.id }, data: changes });
    await prisma.usulanStatusLog.create({
      data: {
        usulanId: usulan.id,
        actorId: actor.id,
        fromStatus: from,
        toStatus: to,
        catatan,
        createdAt: at,
      },
    });
    await markBerkas(prisma, usulan, step);
    await notifyAt(prisma, at, () => notifier.usulanTransition(event, usulan, catatan));
  }
}

/** TMS marks one file; sending again means it was replaced. */
async function markBerkas(
  prisma: PrismaClient,
  usulan: Usulan,
  step: UsulanSeed['riwayat'][number],
): Promise<void> {
  if (step.langkah === 'tms' && step.perbaiki) {
    await prisma.usulanBerkas.update({
      where: {
        usulanId_jenisPersyaratan: { usulanId: usulan.id, jenisPersyaratan: step.perbaiki },
      },
      data: { pemeriksaan: 'perlu_perbaikan', catatan: step.catatan ?? null },
    });
  }
  if (step.langkah === 'kirim-ulang') {
    await prisma.usulanBerkas.updateMany({
      where: { usulanId: usulan.id },
      data: { pemeriksaan: null, catatan: null },
    });
  }
}

/** Notifications sent by `send`, dated `at`. */
async function notifyAt(prisma: PrismaClient, at: Date, send: () => Promise<void>): Promise<void> {
  const last = await prisma.notification.findFirst({ orderBy: { id: 'desc' } });
  await send();
  await prisma.notification.updateMany({
    where: { id: { gt: last?.id ?? 0 } },
    data: { createdAt: at, readAt: at < READ_BEFORE ? at : null },
  });
}

/** Daerah proposals are submitted by the Admin Satker of the province (FR-SATKER-8). */
async function adminOf(prisma: PrismaClient, pegawai: User): Promise<User> {
  const admin = await prisma.user.findFirst({
    where: { role: 'admin_satker', provinsiKode: pegawai.provinsiKode },
    orderBy: { id: 'asc' },
  });
  if (!admin) throw new Error(`No Admin Satker for province ${pegawai.provinsiKode}.`);
  return admin;
}

/** Angka kredit from the fake Harmonis, and the yearly reports with a dummy proof and a review. */
async function seedAngkaKredit(prisma: PrismaClient): Promise<void> {
  const reviewer = await prisma.user.findUniqueOrThrow({ where: { nip: DEMO_ACCOUNTS[0].nip } });
  const notifier = new NotificationDispatcher(prisma as PrismaService);
  const syncedAt = new Date(ANGKA_KREDIT_SYNCED_AT);
  for (const [nip, nilai] of Object.entries(FAKE_ANGKA_KREDIT)) {
    if (BELUM_SINKRON_HARMONIS.includes(nip)) continue;
    const user = await prisma.user.findUnique({ where: { nip } });
    if (!user || (await prisma.angkaKredit.findUnique({ where: { userId: user.id } }))) continue;
    await prisma.angkaKredit.create({ data: { userId: user.id, nilai, syncedAt } });
  }

  for (const { nip, tahun, at, review, reviewedAt } of LAPORAN_AK_DUMMY) {
    const user = await prisma.user.findUniqueOrThrow({ where: { nip } });
    const unique = { userId_tahun: { userId: user.id, tahun } };
    if (await prisma.laporanAngkaKredit.findUnique({ where: unique })) continue;

    const { filePath, size } = pdf(
      `angka-kredit/seed/${nip}-${tahun}.pdf`,
      `Laporan Angka Kredit ${tahun}`,
    );
    const nilai = FAKE_ANGKA_KREDIT[nip];
    const reviewed = review.status !== 'terkirim';
    const laporan = await prisma.laporanAngkaKredit.create({
      data: {
        userId: user.id,
        tahun,
        // Last year's report has last year's value
        angkaKredit: tahun === 2026 ? nilai : Math.max(0, nilai - 12.5),
        buktiPath: filePath,
        buktiName: `laporan-angka-kredit-${tahun}.pdf`,
        buktiSize: size,
        submittedAt: new Date(at),
        status: review.status,
        ...(reviewed && {
          reviewCatatan: review.catatan ?? null,
          reviewedById: reviewer.id,
          reviewedAt: new Date(reviewedAt),
        }),
      },
    });
    if (reviewed)
      await notifyAt(prisma, new Date(reviewedAt), () => notifier.laporanReview(laporan));
  }
}

/** Writes a dummy PDF at a fixed path under the private storage. */
function pdf(filePath: string, label: string): { filePath: string; size: number } {
  const content = placeholderPdf(label);
  const target = join(storageRoot(), filePath);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
  return { filePath, size: content.length };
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
