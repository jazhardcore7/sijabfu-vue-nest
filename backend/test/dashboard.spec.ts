import { ROLE_LABELS, STATUS_LABELS, type StatusKey } from '../src/common/domain';
import { tahunBerjalan } from '../src/angka-kredit/angka-kredit.service';
import {
  DashboardService,
  type ChartBar,
  type PegawaiDashboard,
  type SatkerDashboard,
  type StaffDashboard,
} from '../src/dashboard/dashboard.service';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { UsulanStateMachine } from '../src/usulan/usulan-state-machine';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  signedIn,
  type TestApp,
} from './support/app';

const STATUSES = Object.keys(STATUS_LABELS) as StatusKey[];
const values = (bars: ChartBar[]) =>
  Object.fromEntries(bars.map(({ label, value }) => [label, value]));

describe('Dashboard', () => {
  let app: TestApp;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.usulan.deleteMany();
    await prisma.ssoSyncLog.deleteMany();
  });
  afterEach(() => jest.restoreAllMocks());

  const open = async <T>(user: User, query = '') =>
    (await (await signedIn(app, user)).get(`/api/dashboard${query}`).expect(200)).body as T;

  describe('FR-DASH-3 pegawai', () => {
    it.each<[StatusKey, number, string[]]>([
      ['verifikasi', 0, ['active', 'pending', 'pending', 'pending']],
      ['perbaikan', 0, ['perbaikan', 'pending', 'pending', 'pending']],
      ['disetujui', 25, ['done', 'active', 'pending', 'pending']],
      ['ditetapkan', 50, ['done', 'done', 'active', 'pending']],
      ['selesai', 100, ['done', 'done', 'done', 'done']],
    ])('FR-DASH-3 at %s: %i%%', async (statusKey, progress, states) => {
      const pegawai = await createUser(app, ACTORS.pegawai_pusat);
      await createUsulan(app, pegawai, 'selesai', { catatan: 'Yang lama' });
      await createUsulan(app, pegawai, statusKey, { catatan: 'Terbaru', hasilVerifikasi: 'ms' });
      await createUsulan(app, pegawai, null);

      const { type, usulan } = await open<PegawaiDashboard>(pegawai);
      expect(type).toBe('pegawai');
      expect(usulan).toMatchObject({
        statusKey,
        statusLabel: STATUS_LABELS[statusKey],
        hasilVerifikasi: 'ms',
        jenisUsulan: 'Inpassing',
        catatan: 'Terbaru',
        progress,
      });
      expect(usulan?.stages.map(({ state }) => state)).toEqual(states);
    });

    it('FR-DASH-3 shows identity, angka kredit and the report of this year', async () => {
      const pegawai = await createUser(app, {
        ...ACTORS.pegawai_pusat,
        jabatan: 'Statistisi Ahli Pertama',
        unitKerja: 'BPS RI Pusat',
      });
      const other = await createUser(app, ACTORS.pegawai_pusat);
      await createUsulan(app, other, 'verifikasi');
      const tahun = tahunBerjalan();
      expect(await open(pegawai)).toEqual({
        type: 'pegawai',
        identitas: { jabatan: 'Statistisi Ahli Pertama', unitKerja: 'BPS RI Pusat' },
        usulan: null,
        aktivitas: [],
        angkaKredit: null,
        laporan: { tahun, terkirim: false },
      });

      const syncedAt = new Date('2026-12-02T00:00:00Z');
      await prisma.angkaKredit.create({ data: { userId: pegawai.id, nilai: 62.5, syncedAt } });
      const laporan = (userId: number, year: number) =>
        prisma.laporanAngkaKredit.create({
          data: {
            userId,
            tahun: year,
            angkaKredit: 62.5,
            buktiPath: 'angka-kredit/uji.pdf',
            buktiName: 'bukti.pdf',
            buktiSize: 14,
            submittedAt: new Date(),
          },
        });
      await laporan(pegawai.id, tahun - 1);
      await laporan(other.id, tahun);
      let data = await open<PegawaiDashboard>(pegawai);
      expect(data.angkaKredit).toEqual({ nilai: 62.5, syncedAt: syncedAt.toISOString() });
      expect(data.laporan).toEqual({ tahun, terkirim: false });

      await laporan(pegawai.id, tahun);
      data = await open<PegawaiDashboard>(pegawai);
      expect(data.laporan).toEqual({ tahun, terkirim: true });
    });

    it('FR-DASH-3 lists the 5 latest status changes of own proposals as Aktivitas', async () => {
      const pegawai = await createUser(app, ACTORS.pegawai_pusat);
      const other = await createUser(app, ACTORS.pegawai_pusat);
      const machine = app.get(UsulanStateMachine);
      const timJf = await createUser(app, ACTORS.tim_jf);
      await machine.submit(await createUsulan(app, other, null), other);

      const first = await createUsulan(app, pegawai, null);
      await machine.submit(first, pegawai);
      await machine.decide(first, timJf, 'tms', 'SKP belum lengkap');
      await machine.resubmit(first, pegawai);
      await machine.decide(first, timJf, 'ms', 'Lengkap');
      await machine.issueSurat(first, timJf, 'usulan/uji/surat.pdf');
      await machine.complete(first, timJf, 'usulan/uji/sertifikat.pdf', 'Lulus');

      const { aktivitas, usulan } = await open<PegawaiDashboard>(pegawai);
      expect(usulan).toMatchObject({ statusKey: 'selesai', diajukanSendiri: true });
      expect(aktivitas.map(({ judul, catatan }) => [judul, catatan])).toEqual([
        ['Sertifikat UKOM diunggah', null],
        ['Surat usulan diterbitkan', null],
        ['Berkas dinyatakan Memenuhi Syarat (MS)', 'Lengkap'],
        ['Usulan dikirim ulang setelah perbaikan', null],
        ['Berkas perlu perbaikan (TMS)', 'SKP belum lengkap'],
      ]);
    });

    it('FR-SATKER-6 tells a Pegawai Daerah that the Admin Satker submitted it', async () => {
      const admin = await createUser(app, ACTORS.admin_satker);
      const pegawai = await createUser(app, ACTORS.pegawai_daerah);
      const usulan = await createUsulan(app, pegawai, null, { submittedById: admin.id });
      await app.get(UsulanStateMachine).submit(usulan, admin);

      const data = await open<PegawaiDashboard>(pegawai);
      expect(data.usulan).toMatchObject({ statusKey: 'verifikasi', diajukanSendiri: false });
      expect(data.aktivitas.map(({ judul }) => judul)).toEqual([
        'Usulan dikirim oleh Admin Satuan Kerja',
      ]);
    });
  });

  describe('Admin Satker', () => {
    it('FR-SATKER-5, FR-SATKER-15 shows only what this Admin submitted', async () => {
      const admin = await createUser(app, ACTORS.admin_satker);
      const otherAdmin = await createUser(app, ACTORS.admin_satker);
      const daerah = (name: string) => createUser(app, { ...ACTORS.pegawai_daerah, name });
      const own = { submittedById: admin.id };
      await createUsulan(app, await daerah('Milik 1'), 'verifikasi', own);
      await createUsulan(app, await daerah('Milik 2'), 'perbaikan', own);
      await createUsulan(app, await daerah('Milik 3'), 'selesai', own);
      await createUsulan(app, await daerah('Draf'), null, own);
      const foreign = await daerah('Admin Lain');
      await createUsulan(app, foreign, 'verifikasi', { submittedById: otherAdmin.id });
      await createUsulan(app, await daerah('Mandiri'), 'verifikasi');

      const data = await open<SatkerDashboard>(admin);
      expect(data).toMatchObject({
        type: 'admin_satker',
        satkerLabel: 'Provinsi',
        provinsi: 'Jawa Barat',
        total: 3,
        draf: 1,
        notifications: [],
      });
      expect(values(data.perStatus)).toEqual({
        Verifikasi: 1,
        Perbaikan: 1,
        'Disetujui (MS)': 0,
        Ditetapkan: 0,
        Selesai: 1,
      });
      // Unfinished only, recently updated first
      expect(data.dalamProses.map((item) => [item.namaLengkap, item.statusLabel])).toEqual([
        ['Draf', 'Draf'],
        ['Milik 2', 'Perbaikan'],
        ['Milik 1', 'Verifikasi'],
      ]);
    });

    it('FR-SATKER-5 lists at most 10 unfinished proposals and tells that the province is empty', async () => {
      const admin = await createUser(app, {
        ...ACTORS.admin_satker,
        satkerTipe: null,
        provinsiKode: null,
      });
      for (let i = 0; i < 11; i++) {
        const pegawai = await createUser(app, ACTORS.pegawai_daerah);
        await createUsulan(app, pegawai, 'verifikasi', { submittedById: admin.id });
      }
      const data = await open<SatkerDashboard>(admin);
      expect(data).toMatchObject({ total: 11, provinsi: null, satkerLabel: 'Belum diisi' });
      expect(data.dalamProses).toHaveLength(10);
    });
  });

  describe('Staff', () => {
    it('FR-DASH-4 counts per status, jenis and month of the last 12, without drafts', async () => {
      const timJf = await createUser(app, ACTORS.tim_jf);
      const make = async (statusKey: StatusKey | null, jenisUsulan: string, date?: string) =>
        createUsulan(app, await createUser(app), statusKey, {
          jenisUsulan,
          submittedAt: date && new Date(date),
        });
      await make('verifikasi', 'Inpassing', '2026-11-02T00:00:00Z');
      await make('verifikasi', 'Konsultasi JF', '2026-11-20T00:00:00Z');
      // Already November in Jakarta
      await make('perbaikan', 'Inpassing', '2026-10-31T18:00:00Z');
      await make('disetujui', 'Uji Kompetensi Kenaikan Jenjang', '2026-06-01T00:00:00Z');
      await make('selesai', 'Inpassing', '2025-11-30T17:00:00Z');
      // Still November 2025 in Jakarta: too old for the month chart
      await make('selesai', 'Inpassing', '2025-11-30T16:59:59Z');
      await make(null, 'Inpassing');

      jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-15T00:00:00Z'));
      const { charts } = await app.get(DashboardService).staff(timJf, undefined);

      expect(values(charts.status)).toEqual({
        Verifikasi: 2,
        Perbaikan: 1,
        'Disetujui (MS)': 1,
        Ditetapkan: 0,
        Selesai: 2,
      });
      expect(charts.status.map(({ key }) => key)).toEqual(STATUSES);
      expect(values(charts.jenis)).toEqual({
        'Uji Kompetensi Kenaikan Jenjang': 1,
        'Uji Kompetensi Perpindahan Jabatan Lain': 0,
        'Konsultasi JF': 1,
        Inpassing: 4,
      });
      expect(charts.bulan).toHaveLength(12);
      expect([charts.bulan[0], charts.bulan[11]]).toEqual([
        { label: 'Des 2025', value: 1 },
        { label: 'Nov 2026', value: 3 },
      ]);
      expect(values(charts.bulan)).toMatchObject({ 'Okt 2026': 0, 'Jun 2026': 1 });
    });

    it('FR-DASH-4, FR-SATKER-18 pages the proposals by 15 with "Diajukan oleh"', async () => {
      const admin = await createUser(app, { ...ACTORS.admin_satker, name: 'Admin Jabar' });
      for (let i = 0; i < 16; i++) {
        await createUsulan(app, await createUser(app), 'verifikasi', {
          submittedAt: new Date(Date.UTC(2026, 0, i + 1)),
          ...(i === 15 ? { submittedById: admin.id } : {}),
        });
      }
      await createUsulan(app, await createUser(app), null);
      const timJf = await createUser(app, ACTORS.tim_jf);

      const first = await open<StaffDashboard>(timJf);
      expect(first.type).toBe('staf');
      expect(first.usulan.meta).toEqual({ page: 1, perPage: 15, total: 16 });
      expect(first.usulan.data).toHaveLength(15);
      expect(first.usulan.data[0].diajukanOleh).toBe('Admin Jabar (Admin Satuan Kerja Provinsi)');
      expect(first.usulan.data[1].diajukanOleh).toBe('Mandiri');
      const second = await open<StaffDashboard>(timJf, '?page=2&status=selesai');
      expect(second.usulan.data).toHaveLength(1);
      expect(first.superAdmin).toBeNull();
    });

    it('FR-DASH-5 gives a Super Admin the last SSO sync and the users per role', async () => {
      const superAdmin = await createUser(app, ACTORS.super_admin);
      const first = await open<StaffDashboard>(superAdmin);
      expect(first.superAdmin?.ssoSync).toBeNull();
      const expected = await Promise.all(
        Object.entries(ROLE_LABELS).map(async ([key, label]) => ({
          key,
          label,
          value: await prisma.user.count({ where: { role: key } }),
        })),
      );
      expect(first.superAdmin?.usersPerRole).toEqual(expected);

      const log = (startedAt: string, createdCount: number, error: string | null) =>
        prisma.ssoSyncLog.create({
          data: { triggeredById: superAdmin.id, startedAt, createdCount, error },
        });
      await log('2026-11-01T08:00:00.000Z', 1, null);
      await log('2026-11-20T09:00:00.000Z', 4, 'Timeout NIP 123');
      expect((await open<StaffDashboard>(superAdmin)).superAdmin?.ssoSync).toEqual({
        startedAt: '2026-11-20T09:00:00.000Z',
        finishedAt: null,
        createdCount: 4,
        updatedCount: 0,
        failedCount: 0,
        error: 'Timeout NIP 123',
      });
    });
  });
});
