import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verify } from 'argon2';
import { seed } from '../prisma/seed';
import { ANDI_NIP, BUDI_NIP, DEMO_ACCOUNTS, DUMMY_ACCOUNTS } from '../prisma/seed-data';
import { seedAccounts } from '../scripts/seed-accounts';
import { tahunBerjalan } from '../src/angka-kredit/angka-kredit.service';
import { BERKAS_PERSYARATAN } from '../src/common/domain';
import { resolveSatker } from '../src/common/satker';
import { storageRoot } from '../src/config/env';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import {
  createTestApp,
  createUser,
  newAgent,
  post,
  signedIn,
  ssoLogin,
  type TestApp,
} from './support/app';

const SITI_NIP = '199808182022032005';

/** The transitions of usulan-state-machine.ts, without rollback (the seed has none). */
const ALLOWED = new Set([
  'null>verifikasi',
  'verifikasi>disetujui',
  'verifikasi>perbaikan',
  'perbaikan>verifikasi',
  'disetujui>ditetapkan',
  'ditetapkan>selesai',
]);

describe('Seed data (PRD 6.3)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let users: User[];

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seed(prisma);
    users = await prisma.user.findMany();
    // One password hash for all, but files, logs and notifications for 50 proposals
  }, 120_000);
  afterEach(() => {
    process.env.NODE_ENV = 'test';
  });
  afterAll(async () => {
    await app.close();
  });

  const byNip = (nip: string) => users.find((u) => u.nip === nip)!;
  const ofRole = (role: string) => users.filter((u) => u.role === role);

  it('creates 100 accounts, 20 per role, the regulations and no known password', async () => {
    expect(users).toHaveLength(100);
    expect(
      ['pegawai', 'admin_satker', 'tim_jf', 'super_admin', 'pimpinan'].map((r) => ofRole(r).length),
    ).toEqual([20, 20, 20, 20, 20]);
    for (const user of users) expect(await verify(user.passwordHash, 'password')).toBe(false);

    const regulasi = await prisma.regulasi.findMany();
    expect(regulasi).toHaveLength(8);
    expect(regulasi.every((r) => r.filePath === null)).toBe(true);
  }, 60_000);

  it('keeps the 9 demo accounts with their NIP, role and satker', () => {
    for (const { nip, role, satkerTipe, satkerKode, provinsiKode } of DEMO_ACCOUNTS) {
      expect(byNip(nip)).toMatchObject({ role, satkerTipe, satkerKode, provinsiKode });
      expect(byNip(nip).name).toBe(FAKE_DIRECTORY.find((p) => p.nip === nip)!.name);
    }
  });

  it('has a fake directory of the 10 demo people and all 91 dummy accounts', () => {
    // Stage 3: the dummy accounts are in it, so the SIMPEG sync finds them
    expect(FAKE_DIRECTORY).toHaveLength(101);
    expect(new Set(FAKE_DIRECTORY.map((p) => p.nip)).size).toBe(101);
    expect(new Set(FAKE_DIRECTORY.map((p) => p.ssoId)).size).toBe(101);
    expect(FAKE_DIRECTORY.filter((p) => !p.satkerKode).map((p) => p.name)).toEqual([
      'Siti Rahmawati, S.Tr.Stat.',
      'Contoh Pegawai Tanpa Satker',
      'Rizky Ramadhan, S.Tr.Stat.',
    ]);
    for (const account of DUMMY_ACCOUNTS) {
      expect(FAKE_DIRECTORY.find((p) => p.nip === account.nip)).toMatchObject({
        name: account.name,
        email: account.email,
        jabatan: account.jabatan,
        unitKerja: account.unitKerja,
      });
    }
  });

  it('Sinkron SIMPEG finds the dummy accounts and changes nothing', async () => {
    const dewi = byNip('199204122015032001');
    const pegawai = await signedIn(app, dewi);
    const own = await post(pegawai, '/api/pengajuan/sinkron');
    expect(own.body).toMatchObject({
      ok: true,
      message: 'Data berhasil disinkronkan dengan SIMPEG/SIASN.',
    });

    const rina = byNip('199112252014032002');
    const admin = await signedIn(app, byNip('199001012015011001'));
    const forAdmin = await post(admin, `/api/satker/pegawai/${rina.id}/sinkron`);
    expect(forAdmin.body).toMatchObject({
      ok: true,
      message: `Data ${rina.name} berhasil disinkronkan dengan SIMPEG/SIASN.`,
      outOfScope: false,
    });

    // The directory has the seeded values, so nothing changes
    const fields = ['name', 'jabatan', 'unitKerja', 'satkerTipe', 'satkerKode', 'provinsiKode'];
    for (const user of [dewi, rina]) {
      const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      for (const field of fields) {
        expect(after[field as keyof User]).toEqual(user[field as keyof User]);
      }
    }
  });

  it('gives every account a unique NIP and email and a valid satker', () => {
    expect(new Set(users.map((u) => u.nip)).size).toBe(100);
    expect(new Set(users.map((u) => u.email)).size).toBe(100);
    for (const user of users) {
      // Date of birth, TMT CPNS, sex (1 or 2; one demo NIP has 3), sequence
      const [, born, tmt, sex] = /^(\d{8})(\d{6})(\d)\d{3}$/.exec(user.nip) ?? [];
      expect([user.nip, Boolean(born && tmt)]).toEqual([user.nip, true]);
      if (!DEMO_ACCOUNTS.some((d) => d.nip === user.nip)) expect(['1', '2']).toContain(sex);
      const birthYear = Number(born.slice(0, 4));
      expect(Number(tmt.slice(0, 4)) - birthYear).toBeGreaterThanOrEqual(20);
      expect(Number(born.slice(4, 6))).toBeLessThanOrEqual(12);
      expect(user.email).toMatch(/^[\w.]+@[\w.]+$/);

      if (user.satkerKode) {
        const satker = resolveSatker({ satkerKode: user.satkerKode });
        expect([user.nip, user.satkerTipe, user.provinsiKode]).toEqual([
          user.nip,
          satker.satkerTipe,
          satker.provinsiKode,
        ]);
      } else if (user.nip !== SITI_NIP) {
        // Siti stays Pusat without a code (demo account)
        expect([user.nip, user.satkerTipe, user.provinsiKode]).toEqual([user.nip, null, null]);
      }
    }
  });

  it('spreads the roles over Pusat and the provinces', () => {
    const pegawai = ofRole('pegawai');
    const count = (tipe: string | null) => pegawai.filter((u) => u.satkerTipe === tipe).length;
    expect(count('pusat')).toBe(8);
    expect(count('provinsi') + count('kabkota')).toBe(11);
    expect(count(null)).toBe(1);

    const admins = ofRole('admin_satker');
    expect(new Set(admins.map((u) => u.provinsiKode)).size).toBe(20);
    expect(admins.every((u) => u.satkerTipe === 'provinsi')).toBe(true);
    for (const daerah of pegawai.filter((u) => u.provinsiKode)) {
      expect(admins.some((a) => a.provinsiKode === daerah.provinsiKode)).toBe(true);
    }

    for (const user of [...ofRole('tim_jf'), ...ofRole('super_admin'), ...ofRole('pimpinan')]) {
      expect([user.nip, user.satkerTipe]).toEqual([user.nip, 'pusat']);
    }
    for (const user of ofRole('tim_jf')) {
      expect(user.jabatan && user.bidang && user.kontak).toBeTruthy();
    }
  });

  it('gives the pegawai 50 proposals over every status, with lawful histories', async () => {
    const usulan = await prisma.usulan.findMany({
      include: { berkas: true, statusLogs: { orderBy: { id: 'asc' } } },
      orderBy: { id: 'asc' },
    });
    // 18 of stage 1 and 32 finished ones of the last 12 months (stage 2A)
    expect(usulan).toHaveLength(50);
    const perStatus: Record<string, number> = {};
    for (const { statusKey } of usulan) {
      perStatus[statusKey ?? 'draf'] = (perStatus[statusKey ?? 'draf'] ?? 0) + 1;
    }
    expect(perStatus).toEqual({
      draf: 2,
      // Stage 2B: Yusuf (now Kota Cirebon) sent his proposal again after perbaikan
      verifikasi: 6,
      perbaikan: 2,
      disetujui: 3,
      ditetapkan: 2,
      selesai: 35,
    });

    // The Tim JF dashboard and Tabulasi: many months, JF and satkers
    const sent = usulan.filter((u) => u.submittedAt !== null);
    const months = new Set(
      sent
        .filter((u) => u.submittedAt! >= new Date('2026-01-01T00:00:00+07:00'))
        .map((u) => new Date(u.submittedAt!.getTime() + 7 * 3_600_000).getUTCMonth()),
    );
    expect(months.size).toBe(12);
    expect(new Set(sent.map((u) => u.jabatanFungsional)).size).toBeGreaterThanOrEqual(7);
    const satkers = new Set(sent.map((u) => users.find((p) => p.id === u.userId)!.satkerKode));
    expect(satkers.size).toBeGreaterThanOrEqual(10);
    // Stage 2B: Jawa Barat has sent proposals in 5 satkers (Kab. Bandung only has a draft)
    const jabar = new Set(
      sent
        .map((u) => users.find((p) => p.id === u.userId)!)
        .filter((p) => p.provinsiKode === '32')
        .map((p) => p.satkerKode),
    );
    expect([...jabar].sort()).toEqual(['3200', '3201', '3216', '3273', '3274']);

    for (const item of usulan) {
      const pegawai = users.find((u) => u.id === item.userId)!;
      const submitter = users.find((u) => u.id === item.submittedById)!;
      expect(pegawai.role).toBe('pegawai');
      if (pegawai.satkerTipe === 'pusat') expect(submitter.id).toBe(pegawai.id);
      else {
        expect([submitter.role, submitter.provinsiKode]).toEqual([
          'admin_satker',
          pegawai.provinsiKode,
        ]);
      }

      // Each log starts where the previous one ended, over allowed transitions only, in time order
      let status: string | null = null;
      let time = item.createdAt.getTime();
      for (const log of item.statusLogs) {
        expect(log.createdAt.getTime()).toBeGreaterThan(time);
        time = log.createdAt.getTime();
        expect(log.fromStatus).toBe(status);
        expect(ALLOWED.has(`${log.fromStatus}>${log.toStatus}`)).toBe(true);
        const actor = users.find((u) => u.id === log.actorId)!;
        const bySubmitter = log.toStatus === 'verifikasi';
        expect(bySubmitter ? actor.id === submitter.id : actor.role === 'tim_jf').toBe(true);
        status = log.toStatus;
      }
      expect(status).toBe(item.statusKey);
      expect(item.submittedAt === null).toBe(item.statusKey === null);
      expect(item.suratUsulanPath !== null).toBe(['ditetapkan', 'selesai'].includes(status!));
      expect(item.sertifikatPath !== null).toBe(status === 'selesai');

      expect(item.berkas.map((b) => b.jenisPersyaratan).sort()).toEqual(
        Object.keys(BERKAS_PERSYARATAN).sort(),
      );
      for (const berkas of item.berkas) {
        const content = readFileSync(join(storageRoot(), berkas.filePath));
        expect(content.length).toBe(berkas.size);
        expect(content.toString('latin1')).toMatch(/^%PDF-[\s\S]*DOKUMEN DUMMY/);
      }
    }

    // FR-PU-6: at most one proposal that is not selesai, and it is the latest
    for (const pegawai of ofRole('pegawai')) {
      const own = usulan.filter((u) => u.userId === pegawai.id);
      const active = own.filter((u) => u.statusKey !== 'selesai');
      expect(active.length).toBeLessThanOrEqual(1);
      if (active.length) expect(active[0].id).toBe(own[own.length - 1].id);
    }

    const budi = usulan.filter((u) => u.userId === byNip(BUDI_NIP).id);
    expect(budi.map((u) => u.statusKey)).toEqual(['verifikasi']);
    expect(usulan.filter((u) => u.userId === byNip(SITI_NIP).id)).toEqual([]);
    const andi = usulan.find((u) => u.userId === byNip(ANDI_NIP).id)!;
    expect(andi.statusLogs.map((l) => l.toStatus)).toEqual([
      'verifikasi',
      'perbaikan',
      'verifikasi',
    ]);
  });

  it('gives angka kredit to 18 pegawai and a report of this year to 10, not Andi, reviewed or not', async () => {
    expect(await prisma.angkaKredit.count()).toBe(18);
    const laporan = await prisma.laporanAngkaKredit.findMany({ where: { tahun: 2026 } });
    expect(laporan).toHaveLength(10);
    expect(laporan.some((l) => l.userId === byNip(ANDI_NIP).id)).toBe(false);
    for (const { buktiPath, buktiSize } of await prisma.laporanAngkaKredit.findMany()) {
      expect(readFileSync(join(storageRoot(), buktiPath)).length).toBe(buktiSize);
    }
    // The dashboard banner is for the current year: the dummy reports are of 2026
    expect(tahunBerjalan(new Date('2026-12-08T00:00:00Z'))).toBe(2026);
    const reviews = await prisma.laporanAngkaKredit.groupBy({
      by: ['tahun', 'status'],
      _count: true,
      orderBy: [{ tahun: 'asc' }, { status: 'asc' }],
    });
    expect(reviews.map((r) => [r.tahun, r.status, r._count])).toEqual([
      [2025, 'diterima', 12],
      [2025, 'perbaikan', 2],
      [2025, 'terkirim', 1],
      [2026, 'diterima', 4],
      [2026, 'perbaikan', 2],
      [2026, 'terkirim', 4],
    ]);
    const timJf = byNip(DEMO_ACCOUNTS[0].nip);
    for (const row of await prisma.laporanAngkaKredit.findMany()) {
      const reviewed = row.status !== 'terkirim';
      expect([row.reviewedById, row.reviewedAt !== null]).toEqual(
        reviewed ? [timJf.id, true] : [null, false],
      );
      expect(row.reviewCatatan !== null).toBe(row.status === 'perbaikan');
    }
    // Andi: one for the proposal, one for the review of the 2025 report (perbaikan)
    const andi = await prisma.notification.findMany({ where: { userId: byNip(ANDI_NIP).id } });
    expect(andi.map((n) => n.event).sort()).toEqual(['decide', 'laporanPerbaikan']);
  });

  it('can run again without duplicates or changed passwords', async () => {
    const before = await prisma.user.findMany();
    const counts = async () => [
      await prisma.usulan.count(),
      await prisma.usulanStatusLog.count(),
      await prisma.notification.count(),
      await prisma.angkaKredit.count(),
      await prisma.laporanAngkaKredit.count(),
      await prisma.regulasi.count(),
    ];
    const first = await counts();
    await seed(prisma);
    expect(await prisma.user.findMany()).toEqual(before);
    expect(await counts()).toEqual(first);
    expect(first[0]).toBe(50);
  }, 60_000);

  it('FR-AUTH-1 every seeded account signs in through the fake SSO', async () => {
    for (const user of await prisma.user.findMany()) {
      expect([user.nip, (await ssoLogin(newAgent(app), user.nip)).status]).toEqual([user.nip, 200]);
    }
  }, 60_000);

  it('seed:accounts writes a working password for each demo and dummy account only', async () => {
    const other = await createUser(app);
    const path = join(process.env.SIJABFU_TEST_DIR!, 'AKUN_UJI.md');

    expect(await seedAccounts(prisma, path)).toBe(100);

    const markdown = readFileSync(path, 'utf8');
    const rows = [...markdown.matchAll(/\| `(\d+)` \| `([A-Za-z0-9]{16})` \|/g)];
    expect(rows).toHaveLength(100);
    for (const [, nip, password] of rows) {
      const user = await prisma.user.findUniqueOrThrow({ where: { nip } });
      expect(await verify(user.passwordHash, password)).toBe(true);
    }
    expect(markdown).not.toContain(other.nip);
    expect(await prisma.user.findUnique({ where: { id: other.id } })).toEqual(other);
    // 100 hashes and 100 checks
  }, 240_000);

  it('refuses both commands in production', async () => {
    process.env.NODE_ENV = 'production';
    const path = join(process.env.SIJABFU_TEST_DIR!, 'production.md');
    await expect(seed(prisma)).rejects.toThrow('production');
    await expect(seedAccounts(prisma, path)).rejects.toThrow('local/testing');
    expect(existsSync(path)).toBe(false);
  });
});
