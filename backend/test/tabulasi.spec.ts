import type { StatusKey } from '../src/common/domain';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { Tabulasi } from '../src/tabulasi/tabulasi.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  signedIn,
  type Agent,
  type TestApp,
} from './support/app';

describe('Tabulasi', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let staff: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    staff = await signedIn(app, await createUser(app, ACTORS.tim_jf));
  });
  afterAll(async () => {
    await app.close();
  });

  beforeAll(async () => {
    await prisma.usulan.deleteMany();
    const user = (data: Partial<User>) => createUser(app, { role: 'pegawai', ...data });
    const pusat = await user({
      satkerTipe: 'pusat',
      satkerKode: '0000',
      unitKerja: 'Direktorat A',
    });
    const jabar = await user({
      satkerTipe: 'provinsi',
      satkerKode: '3200',
      provinsiKode: '32',
      unitKerja: 'BPS Provinsi Jawa Barat',
    });
    const bandung = await user({
      satkerTipe: 'kabkota',
      satkerKode: '3273',
      provinsiKode: '32',
      unitKerja: 'BPS Kota Bandung',
    });
    const aceh = await user({
      satkerTipe: 'provinsi',
      satkerKode: '1100',
      provinsiKode: '11',
      unitKerja: 'BPS Provinsi Aceh',
    });
    const tanpa = await user({ satkerTipe: null });
    const make = (
      pegawai: User,
      statusKey: StatusKey | null,
      submittedAt: string | null,
      jabatanFungsional = 'Statistisi',
    ) =>
      createUsulan(app, pegawai, statusKey, {
        jabatanFungsional,
        submittedAt: submittedAt && new Date(submittedAt),
      });
    await make(pusat, 'selesai', '2026-03-01T00:00:00Z');
    await make(pusat, 'verifikasi', '2026-11-01T00:00:00Z', 'Pranata Komputer');
    await make(jabar, 'selesai', '2026-05-01T00:00:00Z');
    await make(jabar, 'perbaikan', '2026-10-01T00:00:00Z');
    await make(bandung, 'disetujui', '2026-07-01T00:00:00Z', 'Pranata Komputer');
    // Already 2026 in Jakarta
    await make(aceh, 'ditetapkan', '2025-12-31T17:00:00Z');
    // Still 2025 in Jakarta
    await make(aceh, 'selesai', '2025-12-31T16:59:59Z');
    await make(tanpa, 'verifikasi', '2026-02-01T00:00:00Z');
    await make(pusat, null, null);
  });

  /** The raw bytes, so the BOM stays. */
  const download = (url: string) =>
    staff
      .get(url)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
  const open = async (query = '') =>
    (await staff.get(`/api/tabulasi${query}`).expect(200)).body as Tabulasi;
  const rows = (tabel: Tabulasi) =>
    tabel.groups.map((group) => [
      group.label,
      group.rows.map((row) => [row.satker, row.total, row.counts.selesai, row.persenSelesai]),
    ]);

  it('groups the satkers by province, Pusat first, with a total row and no drafts', async () => {
    const tabel = await open();
    expect(tabel.statuses.map(({ key }) => key)).toEqual([
      'verifikasi',
      'perbaikan',
      'disetujui',
      'ditetapkan',
      'selesai',
    ]);
    expect(rows(tabel)).toEqual([
      ['Pusat', [['BPS RI Pusat', 2, 1, 50]]],
      ['11 Aceh', [['BPS Provinsi Aceh', 2, 1, 50]]],
      [
        '32 Jawa Barat',
        [
          ['BPS Provinsi Jawa Barat', 2, 1, 50],
          ['BPS Kota Bandung', 1, 0, 0],
        ],
      ],
      ['Satker belum diisi', [['Satker belum diisi', 1, 0, 0]]],
    ]);
    expect(tabel.total).toEqual({
      counts: { verifikasi: 2, perbaikan: 1, disetujui: 1, ditetapkan: 1, selesai: 3 },
      total: 8,
      persenSelesai: 38,
    });
    expect(tabel.options.tahun).toEqual([2026, 2025]);
    expect(tabel.options.jf).toContain('Pranata Komputer');
    expect([tabel.jf, tabel.tahun]).toEqual([null, null]);
  });

  it('filters by JF and by the year of sending in Asia/Jakarta', async () => {
    const prakom = await open('?jf=Pranata+Komputer');
    expect(prakom.jf).toBe('Pranata Komputer');
    expect(rows(prakom)).toEqual([
      ['Pusat', [['BPS RI Pusat', 1, 0, 0]]],
      ['32 Jawa Barat', [['BPS Kota Bandung', 1, 0, 0]]],
    ]);

    const tahun2025 = await open('?tahun=2025');
    expect(rows(tahun2025)).toEqual([['11 Aceh', [['BPS Provinsi Aceh', 1, 1, 100]]]]);
    const both = await open('?tahun=2026&jf=Statistisi');
    expect(both.total.total).toBe(5);
    expect(both.total.counts.ditetapkan).toBe(1);

    // Unknown values are ignored
    const unknown = await open('?jf=Astronot&tahun=20x6');
    expect([unknown.jf, unknown.tahun, unknown.total.total]).toEqual([null, null, 8]);

    const empty = await open('?jf=Dokter');
    expect([empty.groups, empty.total.total, empty.total.persenSelesai]).toEqual([[], 0, 0]);
  });

  it('exports the filtered table as CSV for Excel', async () => {
    const response = await download('/api/tabulasi/ekspor?tahun=2026&jf=Statistisi');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="tabulasi-usulan-2026-Statistisi\.csv"/,
    );
    const csv = Buffer.from(response.body as Buffer).toString('utf8');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Provinsi;Satuan Kerja;Verifikasi;Perbaikan;Disetujui (MS);Ditetapkan;Selesai;Total;Persen Selesai',
      'Pusat;BPS RI Pusat;0;0;0;0;1;1;100%',
      '11 Aceh;BPS Provinsi Aceh;0;0;0;1;0;1;0%',
      '32 Jawa Barat;BPS Provinsi Jawa Barat;0;1;0;0;1;2;50%',
      'Satker belum diisi;Satker belum diisi;1;0;0;0;0;1;0%',
      'Total;;1;1;0;1;2;5;40%',
      '',
    ]);

    const all = await download('/api/tabulasi/ekspor');
    expect(all.headers['content-disposition']).toMatch(/filename="tabulasi-usulan\.csv"/);
    const lines = Buffer.from(all.body as Buffer)
      .toString('utf8')
      .split('\r\n');
    expect(lines.at(-2)).toBe('Total;;2;1;1;1;3;8;38%');
  });

  it('is for Tim JF and Super Admin only', async () => {
    const superAdmin = await signedIn(app, await createUser(app, ACTORS.super_admin));
    await superAdmin.get('/api/tabulasi').expect(200);
    for (const actor of ['pegawai_pusat', 'admin_satker'] as const) {
      const agent = await signedIn(app, await createUser(app, ACTORS[actor]));
      await agent.get('/api/tabulasi').expect(403);
      await agent.get('/api/tabulasi/ekspor').expect(403);
    }
  });
});
