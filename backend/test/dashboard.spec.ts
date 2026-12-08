import { ROLE_LABELS, STATUS_LABELS, type StatusKey } from '../src/common/domain';
import { tahunBerjalan } from '../src/angka-kredit/angka-kredit.service';
import {
  DashboardService,
  type ChartBar,
  type PegawaiDashboard,
  type SatkerDashboard,
  type StaffDashboard,
  type TimJfDashboard,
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

  describe('Admin Satker (Admin Provinsi, stage 2B)', () => {
    const KALBAR = (prov: string) =>
      ({
        role: 'pegawai',
        satkerTipe: 'provinsi',
        satkerKode: `${prov}00`,
        provinsiKode: prov,
      }) as const;
    const PONTIANAK = (prov: string) =>
      ({
        role: 'pegawai',
        satkerTipe: 'kabkota',
        satkerKode: `${prov}71`,
        provinsiKode: prov,
      }) as const;
    const now = new Date('2026-12-08T03:00:00Z');
    beforeEach(async () => {
      await prisma.laporanAngkaKredit.deleteMany();
    });

    /** A province of its own per test: users stay between tests. */
    async function kalbar(prov = '61') {
      const admin = await createUser(app, {
        ...ACTORS.admin_satker,
        satkerKode: `${prov}00`,
        provinsiKode: prov,
        unitKerja: 'BPS Provinsi Kalimantan Barat',
      });
      const otherAdmin = await createUser(app, { ...ACTORS.admin_satker, provinsiKode: prov });
      const statistisi = 'Statistisi Ahli Muda';
      const ani = await createUser(app, {
        ...KALBAR(prov),
        name: 'Ani',
        jabatan: statistisi,
        unitKerja: 'BPS Provinsi Kalimantan Barat',
      });
      const budi = await createUser(app, {
        ...PONTIANAK(prov),
        name: 'Budi',
        jabatan: 'Pranata Komputer Ahli Pertama',
        unitKerja: 'BPS Kota Pontianak',
      });
      const pontianak = (name: string) =>
        createUser(app, {
          ...PONTIANAK(prov),
          name,
          jabatan: statistisi,
          unitKerja: 'BPS Kota Pontianak',
        });
      const cici = await pontianak('Cici');
      const dedi = await pontianak('Dedi');
      const eka = await pontianak('Eka');
      await pontianak('Fani');
      const own = { submittedById: admin.id };

      await createUsulan(app, ani, 'selesai', {
        ...own,
        submittedAt: new Date('2026-03-01T03:00:00Z'),
      });
      const aniAktif = await createUsulan(app, ani, 'verifikasi', {
        ...own,
        submittedAt: new Date('2026-10-01T03:00:00Z'),
      });
      // Sent again after perbaikan on 1 December
      await prisma.usulanStatusLog.create({
        data: {
          usulanId: aniAktif.id,
          actorId: admin.id,
          fromStatus: 'perbaikan',
          toStatus: 'verifikasi',
          createdAt: new Date('2026-12-01T03:00:00Z'),
        },
      });
      const budiUsulan = await createUsulan(app, budi, 'verifikasi', {
        submittedById: otherAdmin.id,
        jabatanFungsional: 'Pranata Komputer',
        jenisUsulan: 'Uji Kompetensi Kenaikan Jenjang',
        submittedAt: new Date('2026-11-20T03:00:00Z'),
      });
      await createUsulan(app, cici, 'perbaikan', { ...own, submittedAt: new Date() });
      await createUsulan(app, dedi, null, own);
      await createUsulan(app, eka, 'selesai', {
        ...own,
        submittedAt: new Date('2026-05-01T03:00:00Z'),
      });
      // Out of the province
      await createUsulan(app, await createUser(app, ACTORS.pegawai_pusat), 'verifikasi', {
        submittedAt: new Date(),
      });
      await createUsulan(app, await createUser(app, ACTORS.pegawai_daerah), 'verifikasi', {
        submittedAt: new Date(),
      });

      const laporan = (user: User, status: string, submittedAt: string) =>
        prisma.laporanAngkaKredit.create({
          data: {
            userId: user.id,
            tahun: 2026,
            angkaKredit: 50,
            buktiPath: 'angka-kredit/uji.pdf',
            buktiName: 'bukti.pdf',
            buktiSize: 14,
            status,
            submittedAt: new Date(submittedAt),
          },
        });
      const ciciLaporan = await laporan(cici, 'terkirim', '2026-11-01T03:00:00Z');
      await laporan(ani, 'diterima', '2026-10-01T03:00:00Z');
      await laporan(
        await createUser(app, ACTORS.pegawai_pusat),
        'terkirim',
        '2026-10-01T03:00:00Z',
      );
      return { admin, aniAktif, budiUsulan, ciciLaporan };
    }

    it('FR-SATKER-5, FR-SATKER-15 counts the whole province, whoever submitted', async () => {
      const { admin, aniAktif, budiUsulan, ciciLaporan } = await kalbar();
      const data = await app.get(DashboardService).adminSatker(admin, {}, now);
      expect(data).toMatchObject({
        type: 'admin_satker',
        provinsi: { kode: '61', nama: 'Kalimantan Barat' },
        unitKerja: 'BPS Provinsi Kalimantan Barat',
        jf: null,
        ringkasan: { total: 5, selesai: 2, persenSelesai: 40 },
      });
      expect(data.jfOptions).toContain('Statistisi');
      expect(values(data.ringkasan.perStatus)).toEqual({
        Verifikasi: 2,
        Perbaikan: 1,
        'Disetujui (MS)': 0,
        Ditetapkan: 0,
        Selesai: 2,
      });

      // Waiting at Tim JF, oldest first: a report, then proposals, by the time they entered the status
      expect(data.antrean.total).toBe(3);
      expect(
        data.antrean.items.map(({ jenis, id, nama, satker, label, hari, bisaDibuka }) => [
          jenis,
          id,
          nama,
          satker,
          label,
          hari,
          bisaDibuka,
        ]),
      ).toEqual([
        ['angka_kredit', ciciLaporan.id, 'Cici', 'BPS Kota Pontianak', 'Angka Kredit', 37, true],
        ['usulan', budiUsulan.id, 'Budi', 'BPS Kota Pontianak', 'Usulan UKOM', 18, false],
        ['usulan', aniAktif.id, 'Ani', 'BPS Provinsi Kalimantan Barat', 'Inpassing', 7, true],
      ]);

      expect(data.tracking).toEqual([
        { satker: 'BPS Kota Pontianak', selesai: 1, total: 3, persen: 33 },
        { satker: 'BPS Provinsi Kalimantan Barat', selesai: 1, total: 2, persen: 50 },
      ]);

      // Pegawai in scope by name, at most 5
      expect(data.pegawai.total).toBe(6);
      expect(
        data.pegawai.items.map(({ nama, status, belumLaporAk, bisaDiajukan }) => [
          nama,
          status.key,
          status.label,
          belumLaporAk,
          bisaDiajukan,
        ]),
      ).toEqual([
        ['Ani', 'verifikasi', 'Proses Verifikasi', false, false],
        ['Budi', 'verifikasi', 'Proses Verifikasi', true, false],
        ['Cici', 'perbaikan', 'Perbaikan', false, false],
        ['Dedi', 'draf', 'Draf', true, false],
        ['Eka', 'selesai', 'Selesai', true, true],
      ]);
    });

    it('FR-SATKER-5 follows the JF filter on every card', async () => {
      const { admin, aniAktif, ciciLaporan } = await kalbar('62');
      const data = await app.get(DashboardService).adminSatker(admin, { jf: 'Statistisi' }, now);
      expect(data.jf).toBe('Statistisi');
      expect(data.ringkasan).toMatchObject({ total: 4, selesai: 2, persenSelesai: 50 });
      expect(data.antrean.items.map((item) => item.id)).toEqual([ciciLaporan.id, aniAktif.id]);
      expect(data.tracking.map((row) => [row.satker, row.total])).toEqual([
        ['BPS Kota Pontianak', 2],
        ['BPS Provinsi Kalimantan Barat', 2],
      ]);
      expect(data.pegawai.total).toBe(5);
      expect(data.pegawai.items.map((p) => [p.nama, p.status.label, p.bisaDiajukan])).toEqual([
        ['Ani', 'Proses Verifikasi', false],
        ['Cici', 'Perbaikan', false],
        ['Dedi', 'Draf', false],
        ['Eka', 'Selesai', true],
        ['Fani', 'Belum mengusulkan', true],
      ]);

      // Through the API, with the JF of the query
      const viaApi = await open<SatkerDashboard>(admin, '?jf=Statistisi');
      expect([viaApi.type, viaApi.jf, viaApi.ringkasan.total]).toEqual([
        'admin_satker',
        'Statistisi',
        4,
      ]);
    });

    it('FR-SATKER-5 shows nothing when the Admin has no province', async () => {
      await kalbar('63');
      const admin = await createUser(app, {
        ...ACTORS.admin_satker,
        satkerTipe: null,
        provinsiKode: null,
      });
      const data = await open<SatkerDashboard>(admin);
      expect(data).toMatchObject({
        provinsi: null,
        ringkasan: { total: 0, selesai: 0, persenSelesai: 0 },
        antrean: { total: 0, items: [] },
        tracking: [],
        pegawai: { total: 0, items: [] },
      });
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
      // Tim JF has its own dashboard since stage 2A
      const superAdmin = await createUser(app, ACTORS.super_admin);

      const first = await open<StaffDashboard>(superAdmin);
      expect(first.type).toBe('staf');
      expect(first.usulan.meta).toEqual({ page: 1, perPage: 15, total: 16 });
      expect(first.usulan.data).toHaveLength(15);
      expect(first.usulan.data[0].diajukanOleh).toBe('Admin Jabar (Admin Satuan Kerja Provinsi)');
      expect(first.usulan.data[1].diajukanOleh).toBe('Mandiri');
      const second = await open<StaffDashboard>(superAdmin, '?page=2&status=selesai');
      expect(second.usulan.data).toHaveLength(1);
      expect(first.superAdmin).not.toBeNull();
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

  describe('Tim JF', () => {
    const pegawai = (data: Partial<User>) => createUser(app, { role: 'pegawai', ...data });
    const JABAR = {
      satkerTipe: 'provinsi',
      satkerKode: '3200',
      provinsiKode: '32',
      unitKerja: 'BPS Provinsi Jawa Barat',
    };
    const BANDUNG = {
      satkerTipe: 'kabkota',
      satkerKode: '3273',
      provinsiKode: '32',
      unitKerja: 'BPS Kota Bandung',
    };

    it('counts every card from the data, and every card but Pengguna follows the JF filter', async () => {
      const pusat = await pegawai({ satkerTipe: 'pusat', satkerKode: '0000' });
      const jabar = await pegawai(JABAR);
      const bandung = await pegawai(BANDUNG);
      const make = (user: User, statusKey: StatusKey | null, jf: string, date: string | null) =>
        createUsulan(app, user, statusKey, {
          jabatanFungsional: jf,
          submittedAt: date && new Date(date),
        });
      await make(pusat, 'selesai', 'Statistisi', '2026-02-10T00:00:00Z');
      await make(pusat, 'selesai', 'Statistisi', '2026-06-10T00:00:00Z');
      await make(pusat, 'verifikasi', 'Statistisi', '2026-11-10T00:00:00Z');
      await make(jabar, 'selesai', 'Statistisi', '2026-06-20T00:00:00Z');
      await make(jabar, 'perbaikan', 'Statistisi', '2026-11-20T00:00:00Z');
      await make(bandung, 'disetujui', 'Pranata Komputer', '2026-06-01T00:00:00Z');
      await make(bandung, 'ditetapkan', 'Pranata Komputer', '2026-09-01T00:00:00Z');
      await make(bandung, 'selesai', 'Pranata Komputer', '2025-01-01T00:00:00Z');
      await make(jabar, null, 'Statistisi', null);

      const service = app.get(DashboardService);
      const now = new Date('2026-12-08T03:00:00Z');
      const all = await service.timJf({}, now);
      expect(all.type).toBe('tim_jf');
      expect(all.jf).toBeNull();
      expect(all.ringkasan).toMatchObject({ total: 8, selesai: 4, persenSelesai: 50 });
      expect(values(all.ringkasan.perStatus)).toEqual({
        Verifikasi: 1,
        Perbaikan: 1,
        'Disetujui (MS)': 1,
        Ditetapkan: 1,
        Selesai: 4,
      });
      expect(all.tracking).toEqual([
        { satker: 'BPS Kota Bandung', selesai: 1, total: 3, persen: 33 },
        { satker: 'BPS RI Pusat', selesai: 2, total: 3, persen: 67 },
        { satker: 'BPS Provinsi Jawa Barat', selesai: 1, total: 2, persen: 50 },
      ]);
      expect(all.tren).toHaveLength(12);
      expect([all.tren[0].label, all.tren[11].label]).toEqual(['Jan 2026', 'Des 2026']);
      expect(values(all.tren)).toMatchObject({
        'Feb 2026': 1,
        'Jun 2026': 3,
        'Sep 2026': 1,
        'Nov 2026': 2,
      });
      expect(all.tren.reduce((sum, bar) => sum + bar.value, 0)).toBe(7);
      expect(all.perluPerhatian.total).toBe(2);

      const active = async (role: string) => prisma.user.count({ where: { role, isActive: true } });
      const pengguna = [
        { key: 'pegawai', label: 'Pegawai', value: await active('pegawai') },
        { key: 'admin_satker', label: 'Admin Provinsi', value: await active('admin_satker') },
        { key: 'tim_jf', label: 'Admin JF', value: await active('tim_jf') },
        { key: 'super_admin', label: 'Super Admin', value: await active('super_admin') },
      ];
      expect(all.pengguna).toEqual(pengguna);

      const statistisi = await service.timJf({ jf: 'Statistisi' }, now);
      expect(statistisi.jf).toBe('Statistisi');
      expect(statistisi.ringkasan).toMatchObject({ total: 5, selesai: 3, persenSelesai: 60 });
      expect(statistisi.tracking).toEqual([
        { satker: 'BPS RI Pusat', selesai: 2, total: 3, persen: 67 },
        { satker: 'BPS Provinsi Jawa Barat', selesai: 1, total: 2, persen: 50 },
      ]);
      expect(values(statistisi.tren)).toMatchObject({ 'Jun 2026': 2, 'Sep 2026': 0 });
      expect(statistisi.perluPerhatian.total).toBe(2);
      expect(statistisi.pengguna).toEqual(pengguna);

      const prakom = await service.timJf({ jf: 'Pranata Komputer' }, now);
      expect(prakom.ringkasan).toMatchObject({ total: 3, selesai: 1 });
      expect(prakom.perluPerhatian).toEqual({ total: 0, items: [] });

      const empty = await service.timJf({ jf: 'Dokter' }, now);
      expect(empty.ringkasan).toEqual({
        total: 0,
        selesai: 0,
        persenSelesai: 0,
        perStatus: expect.any(Array) as unknown,
      });
      expect([empty.tracking, empty.tren.every((bar) => bar.value === 0)]).toEqual([[], true]);

      // An unknown JF gives every JF
      expect((await service.timJf({ jf: 'Astronot' }, now)).ringkasan.total).toBe(8);
    });

    it('lists verifikasi and perbaikan waiting longest first, at most 4, with the days', async () => {
      const timJf = await createUser(app, ACTORS.tim_jf);
      const jabar = await pegawai({ ...JABAR, name: 'Pegawai Jabar' });
      const make = async (statusKey: StatusKey, name: string, logs: [string | null, string][]) => {
        const usulan = await createUsulan(app, await pegawai({ ...BANDUNG, name }), statusKey, {
          submittedAt: new Date('2026-09-01T00:00:00Z'),
        });
        for (const [fromStatus, at] of logs) {
          await prisma.usulanStatusLog.create({
            data: {
              usulanId: usulan.id,
              actorId: timJf.id,
              fromStatus,
              toStatus: statusKey,
              createdAt: new Date(at),
            },
          });
        }
        return usulan;
      };
      // Sent in October, sent again after perbaikan on 1 December: 7 days
      const a = await make('verifikasi', 'A', [
        [null, '2026-10-01T03:00:00Z'],
        ['perbaikan', '2026-12-01T03:00:00Z'],
      ]);
      const b = await make('perbaikan', 'B', [['verifikasi', '2026-11-20T03:00:00Z']]);
      const d = await make('verifikasi', 'D', [[null, '2026-11-25T02:00:00Z']]);
      const e = await make('verifikasi', 'E', [[null, '2026-12-05T04:00:00Z']]);
      // No log: since sending, the newest
      await createUsulan(app, jabar, 'verifikasi', {
        submittedAt: new Date('2026-12-07T10:00:00Z'),
      });
      await make('disetujui', 'Bukan', [[null, '2026-01-01T00:00:00Z']]);

      const { perluPerhatian } = await app
        .get(DashboardService)
        .timJf({}, new Date('2026-12-08T03:00:00Z'));
      expect(perluPerhatian.total).toBe(5);
      expect(
        perluPerhatian.items.map(({ id, namaLengkap, satker, statusKey, statusLabel, hari }) => [
          id,
          namaLengkap,
          satker,
          statusKey,
          statusLabel,
          hari,
        ]),
      ).toEqual([
        [b.id, 'B', 'BPS Kota Bandung', 'perbaikan', 'Perbaikan', 18],
        [d.id, 'D', 'BPS Kota Bandung', 'verifikasi', 'Verifikasi', 13],
        [a.id, 'A', 'BPS Kota Bandung', 'verifikasi', 'Verifikasi', 7],
        [e.id, 'E', 'BPS Kota Bandung', 'verifikasi', 'Verifikasi', 2],
      ]);
      expect(perluPerhatian.items[2].sejak).toEqual(new Date('2026-12-01T03:00:00Z'));
    });

    it('gives Tim JF its dashboard with the filter of the query; Super Admin keeps the staff one', async () => {
      await createUsulan(app, await pegawai(JABAR), 'selesai', {
        jabatanFungsional: 'Statistisi',
        submittedAt: new Date(),
      });
      await createUsulan(app, await pegawai(JABAR), 'verifikasi', {
        jabatanFungsional: 'Pranata Komputer',
        submittedAt: new Date(),
      });
      const timJf = await createUser(app, ACTORS.tim_jf);
      const all = await open<TimJfDashboard>(timJf);
      expect([all.type, all.jf, all.ringkasan.total]).toEqual(['tim_jf', null, 2]);
      expect(all.jfOptions).toContain('Statistisi');
      const filtered = await open<TimJfDashboard>(timJf, '?jf=Statistisi');
      expect([filtered.jf, filtered.ringkasan.total, filtered.ringkasan.persenSelesai]).toEqual([
        'Statistisi',
        1,
        100,
      ]);

      const superAdmin = await open<StaffDashboard>(await createUser(app, ACTORS.super_admin));
      expect(superAdmin.type).toBe('staf');
    });
  });
});
