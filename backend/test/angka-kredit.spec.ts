import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tahunBerjalan } from '../src/angka-kredit/angka-kredit.service';
import { storageRoot } from '../src/config/env';
import type { User } from '../src/generated/prisma/client';
import { FAKE_ANGKA_KREDIT } from '../src/harmonis/fake-harmonis.client';
import { HarmonisService } from '../src/harmonis/harmonis.service';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  post,
  postForm,
  signedIn,
  storedFiles,
  type Agent,
  type TestApp,
} from './support/app';

const ANDI_NIP = '199606162021011003';
/** Other NIPs of the fake Harmonis: one per test, under the login limit of 5 per NIP. */
const NIPS = Object.keys(FAKE_ANGKA_KREDIT).filter((nip) => nip !== ANDI_NIP);
let next = 0;

interface View {
  angkaKredit: { nilai: number; syncedAt: string } | null;
  tahun: number;
  laporanTahunIni: { tahun: number; angkaKredit: number; buktiName: string } | null;
  riwayat: { tahun: number }[];
  maxMb: number;
}

describe('Pelaporan Angka Kredit', () => {
  let app: TestApp;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.HARMONIS_DRIVER;
  });

  const show = async (agent: Agent) =>
    (await agent.get('/api/angka-kredit').expect(200)).body as View;
  const sinkron = async (agent: Agent) => {
    const response = await post(agent, '/api/angka-kredit/sinkron');
    expect(response.status).toBe(200);
    return response.body as { ok: boolean; message: string; angkaKredit: View['angkaKredit'] };
  };
  const kirim = (agent: Agent, catatan = 'Laporan tahunan', content = '%PDF-1.4 bukti') =>
    postForm(agent, '/api/angka-kredit/laporan', { catatan }, { bukti: { content } });

  /** A pegawai whose NIP is in the fake Harmonis. */
  async function inHarmonis(
    actor: 'pegawai_pusat' | 'pegawai_daerah' = 'pegawai_pusat',
    nip = NIPS[next++],
  ) {
    const user = await createUser(app, { ...ACTORS[actor], nip });
    return { user, agent: await signedIn(app, user), nilai: FAKE_ANGKA_KREDIT[nip] };
  }

  it('syncs the angka kredit from the fake Harmonis and stores the time', async () => {
    const { user, agent } = await inHarmonis('pegawai_pusat', ANDI_NIP);
    expect(await show(agent)).toEqual({
      angkaKredit: null,
      tahun: tahunBerjalan(),
      laporanTahunIni: null,
      riwayat: [],
      maxMb: 5,
    });

    const before = Date.now();
    const result = await sinkron(agent);
    expect(result).toMatchObject({
      ok: true,
      message: 'Angka kredit berhasil disinkronkan dari Harmonis.',
      angkaKredit: { nilai: FAKE_ANGKA_KREDIT[ANDI_NIP] },
    });
    const stored = await prisma.angkaKredit.findUniqueOrThrow({ where: { userId: user.id } });
    expect(stored.nilai).toBe(62.5);
    expect(stored.syncedAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect((await show(agent)).angkaKredit?.nilai).toBe(62.5);

    // Again: still one row
    await sinkron(agent);
    expect(await prisma.angkaKredit.count({ where: { userId: user.id } })).toBe(1);
  });

  it('keeps the stored value when Harmonis does not know the NIP or fails', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_pusat);
    const agent = await signedIn(app, pegawai);
    expect(await sinkron(agent)).toEqual({
      ok: false,
      message:
        'Data angka kredit NIP Anda tidak ditemukan di Harmonis. Angka kredit yang tersimpan tetap dipakai.',
      angkaKredit: null,
    });

    const syncedAt = new Date('2026-01-02T00:00:00Z');
    await prisma.angkaKredit.create({ data: { userId: pegawai.id, nilai: 10, syncedAt } });
    jest
      .spyOn(app.get(HarmonisService), 'client')
      .mockReturnValue({ angkaKreditByNip: () => Promise.reject(new Error('timeout')) });
    expect(await sinkron(agent)).toEqual({
      ok: false,
      message: 'Sinkron Harmonis gagal. Angka kredit yang tersimpan tetap dipakai.',
      angkaKredit: { nilai: 10, syncedAt: syncedAt.toISOString() },
    });

    jest.restoreAllMocks();
    process.env.HARMONIS_DRIVER = 'harmonis-asli';
    expect((await sinkron(agent)).message).toBe(
      'Driver "harmonis-asli" belum dikonfigurasi. Angka kredit yang tersimpan tetap dipakai.',
    );

    // The production warning names Harmonis, not SSO/SIMPEG
    delete process.env.HARMONIS_DRIVER;
    process.env.NODE_ENV = 'production';
    try {
      expect((await app.get(HarmonisService).syncUser(pegawai)).message).toBe(
        'Driver Harmonis "fake" tidak diizinkan di production. Angka kredit yang tersimpan tetap dipakai.',
      );
    } finally {
      process.env.NODE_ENV = 'test';
    }
  });

  it.each(['pegawai_pusat', 'pegawai_daerah'] as const)(
    'a %s sends the report of this year once, with a private PDF',
    async (actor) => {
      const { user, agent, nilai } = await inHarmonis(actor);
      expect((await kirim(agent)).body).toMatchObject({
        message: 'Angka kredit belum tersedia. Sinkronkan dari Harmonis terlebih dahulu.',
      });

      await sinkron(agent);
      const response = await kirim(agent, '  Laporan tahunan  ');
      expect(response.status).toBe(200);
      const tahun = tahunBerjalan();
      expect(response.body).toMatchObject({
        message: `Laporan angka kredit tahun ${tahun} berhasil dikirim.`,
        laporan: { tahun, angkaKredit: nilai, buktiName: 'berkas.pdf', catatan: 'Laporan tahunan' },
      });
      const laporan = await prisma.laporanAngkaKredit.findFirstOrThrow({
        where: { userId: user.id },
      });
      expect(laporan).toMatchObject({ tahun, status: 'terkirim', buktiSize: 14 });
      expect(laporan.buktiPath).toMatch(/^angka-kredit\/[\w-]+\.pdf$/);
      expect(readFileSync(join(storageRoot(), laporan.buktiPath), 'latin1')).toBe('%PDF-1.4 bukti');

      const view = await show(agent);
      expect(view.laporanTahunIni).toMatchObject({ tahun, buktiName: 'berkas.pdf' });
      expect(view.riwayat).toHaveLength(1);

      const files = storedFiles();
      const again = await kirim(agent);
      expect([again.status, (again.body as { message: string }).message]).toEqual([
        422,
        `Laporan angka kredit tahun ${tahun} sudah dikirim.`,
      ]);
      expect(storedFiles()).toEqual(files);

      const pdf = await agent.get(`/api/angka-kredit/laporan/${tahun}/bukti?mode=preview`);
      expect(pdf.status).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect(pdf.headers['cache-control']).toBe('private, no-store');
      expect(pdf.headers['content-disposition']).toMatch(/^inline/);
    },
  );

  it('refuses a missing proof, a file that is not a PDF, and a long note', async () => {
    const { user, agent } = await inHarmonis();
    await sinkron(agent);

    const missing = await postForm(agent, '/api/angka-kredit/laporan', { catatan: '' });
    expect([missing.status, (missing.body as { errors: unknown }).errors]).toEqual([
      422,
      { bukti: ['Bukti laporan wajib diunggah.'] },
    ]);
    const notPdf = await postForm(
      agent,
      '/api/angka-kredit/laporan',
      {},
      { bukti: { name: 'bukti.png', type: 'image/png', content: 'PNG' } },
    );
    expect([notPdf.status, (notPdf.body as { errors: unknown }).errors]).toEqual([
      422,
      { bukti: ['Bukti laporan harus berformat PDF.'] },
    ]);
    const long = await kirim(agent, 'x'.repeat(1001));
    expect([long.status, (long.body as { errors: unknown }).errors]).toEqual([
      422,
      { catatan: ['Catatan maksimal 1000 karakter.'] },
    ]);
    expect(await prisma.laporanAngkaKredit.count({ where: { userId: user.id } })).toBe(0);
  });

  it('shows only own data: another pegawai sees nothing and cannot open the proof', async () => {
    const { user, agent } = await inHarmonis();
    await sinkron(agent);
    await kirim(agent);
    const tahun = tahunBerjalan();

    const other: User = await createUser(app, ACTORS.pegawai_daerah);
    const otherAgent = await signedIn(app, other);
    expect(await show(otherAgent)).toMatchObject({
      angkaKredit: null,
      laporanTahunIni: null,
      riwayat: [],
    });
    await otherAgent.get(`/api/angka-kredit/laporan/${tahun}/bukti`).expect(404);
    expect(await prisma.angkaKredit.count({ where: { userId: other.id } })).toBe(0);
    expect(await prisma.laporanAngkaKredit.count({ where: { userId: user.id } })).toBe(1);

    for (const actor of ['admin_satker', 'tim_jf', 'super_admin'] as const) {
      const staff = await signedIn(app, await createUser(app, ACTORS[actor]));
      await staff.get('/api/angka-kredit').expect(403);
      await staff.get(`/api/angka-kredit/laporan/${tahun}/bukti`).expect(403);
    }
  });
});
