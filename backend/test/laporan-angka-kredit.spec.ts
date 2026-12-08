import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tahunBerjalan } from '../src/angka-kredit/angka-kredit.service';
import { storageRoot } from '../src/config/env';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  post,
  postForm,
  signedIn,
  storeFile,
  type Agent,
  type TestApp,
} from './support/app';

interface ListBody {
  data: { id: number; tahun: number; nama: string; status: string; satker: string }[];
  meta: { page: number; perPage: number; total: number };
  filters: Record<string, { value: string }[]>;
}

describe('Review Pelaporan Angka Kredit', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let timJf: User;
  let staff: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    timJf = await createUser(app, { ...ACTORS.tim_jf, name: 'Reviewer JF' });
    staff = await signedIn(app, timJf);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.laporanAngkaKredit.deleteMany();
  });

  const laporan = (user: User, tahun: number, status = 'terkirim', submittedAt = new Date()) =>
    prisma.laporanAngkaKredit.create({
      data: {
        userId: user.id,
        tahun,
        angkaKredit: 50,
        buktiPath: storeFile('%PDF-1.4 bukti lama'),
        buktiName: 'bukti.pdf',
        buktiSize: 19,
        catatan: 'Catatan pegawai',
        status,
        submittedAt,
        ...(status === 'perbaikan' ? { reviewCatatan: 'Bukti buram', reviewedAt: new Date() } : {}),
      },
    });
  const list = async (query = '') =>
    (await staff.get(`/api/laporan-angka-kredit${query}`).expect(200)).body as ListBody;
  const review = (agent: Agent, id: number, body: object) =>
    post(agent, `/api/laporan-angka-kredit/${id}/review`, body);

  it('lists every report by 15, with filters on year, status, satker, province and name or NIP', async () => {
    const pusat = await createUser(app, { ...ACTORS.pegawai_pusat, name: 'Rina Pusat' });
    const jabar = await createUser(app, {
      ...ACTORS.pegawai_daerah,
      name: 'Dedi Jabar',
      unitKerja: 'BPS Provinsi Jawa Barat',
    });
    const others = [];
    for (let i = 0; i < 14; i++) others.push(await createUser(app, ACTORS.pegawai_pusat));
    await laporan(pusat, 2025, 'diterima', new Date('2025-11-01T00:00:00Z'));
    await laporan(jabar, 2026, 'perbaikan', new Date('2026-11-01T00:00:00Z'));
    for (const [i, user] of others.entries()) {
      await laporan(user, 2026, 'terkirim', new Date(Date.UTC(2026, 9, i + 1)));
    }

    const first = await list();
    expect(first.meta).toEqual({ page: 1, perPage: 15, total: 16 });
    expect(first.data).toHaveLength(15);
    expect(first.data[0]).toMatchObject({ nama: 'Dedi Jabar', satker: 'BPS Provinsi Jawa Barat' });
    expect((await list('?page=2')).data.map((row) => row.nama)).toEqual(['Rina Pusat']);
    expect(first.filters.tahun.map((o) => o.value)).toEqual(['2026', '2025']);
    expect(first.filters.status.map((o) => o.value)).toEqual(['terkirim', 'diterima', 'perbaikan']);

    expect((await list('?tahun=2025')).data.map((row) => row.nama)).toEqual(['Rina Pusat']);
    expect((await list('?status=perbaikan')).meta.total).toBe(1);
    expect((await list('?provinsi=32')).data.map((row) => row.nama)).toEqual(['Dedi Jabar']);
    expect((await list('?satker=pusat')).meta.total).toBe(15);
    expect((await list('?q=Rina')).data.map((row) => row.nama)).toEqual(['Rina Pusat']);
    expect((await list(`?q=${jabar.nip}`)).data.map((row) => row.nama)).toEqual(['Dedi Jabar']);
    // Unknown values are ignored
    expect((await list('?status=x&tahun=abc&provinsi=99')).meta.total).toBe(16);

    // A Super Admin may open it too
    const superAdmin = await signedIn(app, await createUser(app, ACTORS.super_admin));
    await superAdmin.get('/api/laporan-angka-kredit').expect(200);
  });

  it('shows the detail with the note of the pegawai and the proof', async () => {
    const pegawai = await createUser(app, { ...ACTORS.pegawai_pusat, jabatan: 'Statistisi' });
    const row = await laporan(pegawai, 2026);
    const detail = (await staff.get(`/api/laporan-angka-kredit/${row.id}`).expect(200))
      .body as object;
    expect(detail).toMatchObject({
      id: row.id,
      tahun: 2026,
      nama: pegawai.name,
      nip: pegawai.nip,
      jabatan: 'Statistisi',
      satker: 'BPS RI Pusat',
      angkaKredit: 50,
      catatan: 'Catatan pegawai',
      buktiName: 'bukti.pdf',
      status: 'terkirim',
      statusLabel: 'Menunggu Review',
      reviewCatatan: null,
      reviewedBy: null,
      canReview: true,
    });

    const pdf = await staff.get(`/api/laporan-angka-kredit/${row.id}/bukti?mode=preview`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toMatch(/^inline/);
    const download = await staff.get(`/api/laporan-angka-kredit/${row.id}/bukti`);
    expect(download.headers['content-disposition']).toMatch(/^attachment/);
    await staff.get('/api/laporan-angka-kredit/abc').expect(404);
  });

  it('accepts a report once, with the reviewer, the time and a notification', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_daerah);
    const row = await laporan(pegawai, 2026);
    const before = Date.now();

    const response = await review(staff, row.id, { hasil: 'diterima' });
    expect([response.status, response.body]).toEqual([
      200,
      { message: 'Laporan angka kredit tahun 2026 diterima.' },
    ]);
    const stored = await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: row.id } });
    expect(stored).toMatchObject({
      status: 'diterima',
      reviewedById: timJf.id,
      reviewCatatan: null,
    });
    expect(stored.reviewedAt!.getTime()).toBeGreaterThanOrEqual(before - 1000);

    const notifications = await prisma.notification.findMany({ where: { userId: pegawai.id } });
    expect(notifications).toEqual([
      expect.objectContaining({
        kategori: 'angka_kredit',
        event: 'laporanDiterima',
        judul: 'Laporan angka kredit diterima',
        url: '/pelaporan-angka-kredit',
      }),
    ]);

    const detail = (await staff.get(`/api/laporan-angka-kredit/${row.id}`).expect(200))
      .body as object;
    expect(detail).toMatchObject({ reviewedBy: 'Reviewer JF', canReview: false });

    const again = await review(staff, row.id, { hasil: 'perbaikan', catatan: 'Ubah' });
    expect(again.status).toBe(422);
    expect(await prisma.notification.count({ where: { userId: pegawai.id } })).toBe(1);
  });

  it('needs a note for Perlu Perbaikan, and tells the pegawai the note', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_pusat);
    const row = await laporan(pegawai, 2026);

    for (const catatan of [undefined, '   ']) {
      const missing = await review(staff, row.id, { hasil: 'perbaikan', catatan });
      expect([missing.status, (missing.body as { errors: unknown }).errors]).toEqual([
        422,
        { catatan: ['Catatan wajib diisi untuk laporan yang perlu perbaikan.'] },
      ]);
    }
    const wrong = await review(staff, row.id, { hasil: 'ms' });
    expect(wrong.status).toBe(422);
    expect(
      (await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe('terkirim');

    const response = await review(staff, row.id, { hasil: 'perbaikan', catatan: ' Bukti buram ' });
    expect(response.body).toEqual({
      message: 'Laporan angka kredit tahun 2026 dikembalikan untuk perbaikan.',
    });
    expect(
      await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: row.id } }),
    ).toMatchObject({ status: 'perbaikan', reviewCatatan: 'Bukti buram', reviewedById: timJf.id });
    expect(await prisma.notification.findFirst({ where: { userId: pegawai.id } })).toMatchObject({
      event: 'laporanPerbaikan',
      pesan: 'Laporan angka kredit tahun 2026 Anda perlu perbaikan. Catatan: Bukti buram',
    });
  });

  it('lets the pegawai send a report marked Perlu Perbaikan again with a new proof', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_pusat);
    const agent = await signedIn(app, pegawai);
    const tahun = tahunBerjalan();
    await prisma.angkaKredit.create({
      data: { userId: pegawai.id, nilai: 70, syncedAt: new Date() },
    });
    const row = await laporan(pegawai, tahun, 'perbaikan');
    const lalu = await laporan(pegawai, tahun - 1, 'perbaikan');

    const view = (await agent.get('/api/angka-kredit').expect(200)).body as {
      laporanTahunIni: object;
    };
    expect(view.laporanTahunIni).toMatchObject({
      status: 'perbaikan',
      statusLabel: 'Perlu Perbaikan',
      reviewCatatan: 'Bukti buram',
    });

    const kirimUlang = (year: number, content = '%PDF-1.4 bukti baru') =>
      postForm(
        agent,
        `/api/angka-kredit/laporan/${year}/kirim-ulang`,
        { catatan: 'Sudah diperbaiki' },
        { bukti: { content, name: 'bukti-baru.pdf' } },
      );
    const missing = await postForm(agent, `/api/angka-kredit/laporan/${tahun}/kirim-ulang`, {});
    expect((missing.body as { errors: unknown }).errors).toEqual({
      bukti: ['Bukti laporan wajib diunggah.'],
    });

    const response = await kirimUlang(tahun);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      message: `Laporan angka kredit tahun ${tahun} berhasil dikirim ulang.`,
      laporan: {
        status: 'terkirim',
        statusLabel: 'Menunggu Review',
        angkaKredit: 70,
        buktiName: 'bukti-baru.pdf',
        catatan: 'Sudah diperbaiki',
        reviewCatatan: null,
      },
    });
    const stored = await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: row.id } });
    expect(stored).toMatchObject({ reviewedById: null, reviewedAt: null });
    expect(readFileSync(join(storageRoot(), stored.buktiPath), 'latin1')).toBe(
      '%PDF-1.4 bukti baru',
    );
    expect(existsSync(join(storageRoot(), row.buktiPath))).toBe(false);

    // Waits for the review again: no second sending, and back in the list of Tim JF
    expect((await kirimUlang(tahun)).status).toBe(422);
    expect((await list('?status=terkirim')).data.map((r) => r.id)).toEqual([row.id]);

    // An earlier year keeps its angka kredit
    expect((await kirimUlang(tahun - 1)).body).toMatchObject({ laporan: { angkaKredit: 50 } });
    expect(
      (await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: lalu.id } })).status,
    ).toBe('terkirim');

    // Only own reports, by year
    expect((await kirimUlang(9999)).status).toBe(404);
  });

  it('refuses pegawai and Admin Satker, and Tim JF cannot send again for a pegawai', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_pusat);
    const row = await laporan(pegawai, 2026);
    for (const user of [pegawai, await createUser(app, ACTORS.admin_satker)]) {
      const agent = await signedIn(app, user);
      await agent.get('/api/laporan-angka-kredit').expect(403);
      await agent.get(`/api/laporan-angka-kredit/${row.id}`).expect(403);
      await agent.get(`/api/laporan-angka-kredit/${row.id}/bukti`).expect(403);
      expect((await review(agent, row.id, { hasil: 'diterima' })).status).toBe(403);
    }
    expect((await postForm(staff, '/api/angka-kredit/laporan/2026/kirim-ulang', {})).status).toBe(
      403,
    );
    expect(
      (await prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: row.id } })).status,
    ).toBe('terkirim');
  });

  it('lets an Admin Provinsi read the reports of the pegawai in its province only', async () => {
    const kaltim = { satkerTipe: 'kabkota', satkerKode: '6471', provinsiKode: '64' } as const;
    const admin = await signedIn(
      app,
      await createUser(app, { ...ACTORS.admin_satker, satkerKode: '6400', provinsiKode: '64' }),
    );
    const sendiri = await createUser(app, { ...ACTORS.pegawai_daerah, ...kaltim, name: 'Sari' });
    const lain = await createUser(app, { ...ACTORS.pegawai_daerah, ...kaltim, name: 'Tono' });
    const mine = await laporan(sendiri, 2026, 'terkirim', new Date('2026-11-10T00:00:00Z'));
    await laporan(lain, 2025, 'perbaikan', new Date('2025-11-10T00:00:00Z'));
    const pusat = await laporan(await createUser(app, ACTORS.pegawai_pusat), 2026);
    const jabar = await laporan(await createUser(app, ACTORS.pegawai_daerah), 2026);

    const scoped = async (query = '') =>
      (await admin.get(`/api/satker/angka-kredit${query}`).expect(200)).body as ListBody;
    const all = await scoped();
    expect(all.data.map((row) => row.nama)).toEqual(['Sari', 'Tono']);
    expect(Object.keys(all.filters).sort()).toEqual(['status', 'tahun']);
    expect(all.filters.tahun.map((o) => o.value)).toEqual(['2026', '2025']);
    expect((await scoped('?tahun=2025')).data.map((row) => row.nama)).toEqual(['Tono']);
    expect((await scoped('?status=terkirim')).data.map((row) => row.nama)).toEqual(['Sari']);
    expect((await scoped(`?q=${lain.nip}`)).data.map((row) => row.nama)).toEqual(['Tono']);
    // The province is the scope: these filters are ignored
    expect((await scoped('?provinsi=32&satker=pusat')).meta.total).toBe(2);

    const detail = (await admin.get(`/api/satker/angka-kredit/${mine.id}`).expect(200))
      .body as object;
    expect(detail).toMatchObject({ nama: 'Sari', status: 'terkirim', canReview: false });
    const pdf = await admin.get(`/api/satker/angka-kredit/${mine.id}/bukti?mode=preview`);
    expect([pdf.status, pdf.headers['content-type']]).toEqual([200, 'application/pdf']);

    for (const other of [pusat, jabar]) {
      await admin.get(`/api/satker/angka-kredit/${other.id}`).expect(403);
      await admin.get(`/api/satker/angka-kredit/${other.id}/bukti`).expect(403);
    }
    await admin.get('/api/satker/angka-kredit/99999').expect(404);
    // Still read-only, and only for Admin Satker
    expect((await review(admin, mine.id, { hasil: 'diterima' })).status).toBe(403);
    await staff.get('/api/satker/angka-kredit').expect(403);
  });
});
