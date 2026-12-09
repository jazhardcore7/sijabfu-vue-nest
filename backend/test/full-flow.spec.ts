import { BERKAS_PERSYARATAN } from '../src/common/domain';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  post,
  postForm,
  put,
  signedIn,
  storedFiles,
  type TestApp,
  type TestFile,
} from './support/app';

const DATA = {
  nomorSurat: '001/TEST/2026',
  halSurat: 'Permohonan UKOM',
  satuanKerja: 'BPS RI',
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
};

describe('PRD 10 full flow through the API', () => {
  let app: TestApp;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });

  const expectOk = async (request: Promise<{ status: number; body: unknown }>) => {
    const { status, body } = await request;
    expect([status, body]).toEqual([200, expect.anything()]);
  };

  it('FR-PU-4, FR-PU-5, FR-VB-4, FR-MON-4, FR-PS-4, FR-PS-5 submit, TMS, fix, resubmit, MS, surat, download, sertifikat, selesai, download', async () => {
    const pegawai = await createUser(app, ACTORS.pegawai_pusat);
    const agent = await signedIn(app, pegawai);
    const timJf = await createUser(app, ACTORS.tim_jf);
    const staff = await signedIn(app, timJf);

    // 1. The pegawai submits with all files
    const files: Record<string, TestFile> = {};
    for (const key of Object.keys(BERKAS_PERSYARATAN)) files[`berkas[${key}]`] = {};
    await expectOk(postForm(agent, '/api/pengajuan', { ...DATA, aksi: 'kirim' }, files));
    const { id } = await prisma.usulan.findFirstOrThrow({ where: { userId: pegawai.id } });
    const status = async () => (await prisma.usulan.findUniqueOrThrow({ where: { id } })).statusKey;
    const tracked = async () =>
      ((await agent.get(`/api/pelacakan/${id}`).expect(200)).body as { detail: object }).detail;
    expect(await status()).toBe('verifikasi');

    // 2. Tim JF flags a file and decides TMS
    const skp = await prisma.usulanBerkas.findFirstOrThrow({
      where: { usulanId: id, jenisPersyaratan: 'skp' },
    });
    const mark = { id: skp.id, hasil: 'perlu_perbaikan', catatan: 'SKP buram' };
    await expectOk(put(staff, `/api/verifikasi/${id}/pemeriksaan`, { pemeriksaan: [mark] }));
    await expectOk(post(staff, `/api/verifikasi/${id}/keputusan`, { hasil: 'tms' }));
    expect(await status()).toBe('perbaikan');
    expect(await tracked()).toMatchObject({
      usulan: { hasilVerifikasi: 'tms' },
      flaggedBerkas: [{ catatan: 'SKP buram' }],
    });

    // 3. The pegawai replaces the file and resubmits
    const newSkp = { 'berkas[skp]': { name: 'skp-baru.pdf' } };
    await expectOk(postForm(agent, `/api/pengajuan/${id}`, { ...DATA, aksi: 'simpan' }, newSkp));
    await expectOk(post(agent, `/api/pengajuan/${id}/kirim-ulang`));
    expect(await status()).toBe('verifikasi');
    expect(await prisma.usulanBerkas.findUniqueOrThrow({ where: { id: skp.id } })).toMatchObject({
      originalName: 'skp-baru.pdf',
      pemeriksaan: null,
      catatan: null,
    });

    // 4. Tim JF decides MS
    await expectOk(post(staff, `/api/verifikasi/${id}/keputusan`, { hasil: 'ms' }));
    expect(await status()).toBe('disetujui');
    await agent.get(`/api/files/surat/${id}`).expect(403);

    // 5. The surat is uploaded and the pegawai downloads it
    const surat = { surat: { content: '%PDF-1.4 surat' } };
    await expectOk(postForm(staff, `/api/monitoring/${id}/tetapkan`, {}, surat));
    expect(await status()).toBe('ditetapkan');
    expect(await tracked()).toMatchObject({ surat: { uploaded: true } });
    const suratFile = await agent.get(`/api/files/surat/${id}?mode=download`).expect(200);
    expect(String(suratFile.body)).toBe('%PDF-1.4 surat');
    expect(suratFile.headers['content-disposition']).toContain(
      `attachment; filename="surat-usulan-${pegawai.nip}.pdf"`,
    );
    await agent.get(`/api/files/sertifikat/${id}`).expect(403);

    // 6. The sertifikat is uploaded and the pegawai downloads it
    const sertifikat = { sertifikat: { content: '%PDF-1.4 sertifikat' } };
    const fields = { hasilUkom: 'Kompeten' };
    await expectOk(postForm(staff, `/api/monitoring/${id}/selesaikan`, fields, sertifikat));
    expect(await status()).toBe('selesai');
    expect(await tracked()).toMatchObject({
      progress: 100,
      sertifikat: { uploaded: true, hasilUkom: 'Kompeten' },
    });
    const certificate = await agent.get(`/api/files/sertifikat/${id}?mode=download`).expect(200);
    expect(String(certificate.body)).toBe('%PDF-1.4 sertifikat');
    expect(certificate.headers['content-disposition']).toContain(
      `attachment; filename="sertifikat-ukom-${pegawai.nip}.pdf"`,
    );

    const logs = await prisma.usulanStatusLog.findMany({
      where: { usulanId: id },
      orderBy: { id: 'asc' },
    });
    expect(logs.map((log) => [log.fromStatus, log.toStatus, log.actorId])).toEqual([
      [null, 'verifikasi', pegawai.id],
      ['verifikasi', 'perbaikan', timJf.id],
      ['perbaikan', 'verifikasi', pegawai.id],
      ['verifikasi', 'disetujui', timJf.id],
      ['disetujui', 'ditetapkan', timJf.id],
      ['ditetapkan', 'selesai', timJf.id],
    ]);
    // Eight files, the surat and the sertifikat: the replaced SKP is gone
    expect(storedFiles()).toHaveLength(10);
  });

  it('FR-SATKER-8, FR-SATKER-11, FR-SATKER-12, FR-SATKER-14 the same path through an Admin Satker', async () => {
    const admin = await createUser(app, ACTORS.admin_satker);
    const adminAgent = await signedIn(app, admin);
    const pegawai = await createUser(app, ACTORS.pegawai_daerah);
    const agent = await signedIn(app, pegawai);
    const timJf = await createUser(app, ACTORS.tim_jf);
    const staff = await signedIn(app, timJf);
    const filesBefore = storedFiles().length;

    // 1. The Admin submits for the pegawai
    const files: Record<string, TestFile> = {};
    for (const key of Object.keys(BERKAS_PERSYARATAN)) files[`berkas[${key}]`] = {};
    const fields = { ...DATA, aksi: 'kirim', pegawaiId: String(pegawai.id) };
    await expectOk(postForm(adminAgent, '/api/satker/usulan', fields, files));
    const { id } = await prisma.usulan.findFirstOrThrow({ where: { userId: pegawai.id } });
    const tracked = async () =>
      (await adminAgent.get(`/api/satker/pelacakan/${id}`).expect(200)).body as object;
    expect(await tracked()).toMatchObject({ usulan: { statusKey: 'verifikasi' } });

    // 2. Tim JF flags a file and decides TMS
    const skp = await prisma.usulanBerkas.findFirstOrThrow({
      where: { usulanId: id, jenisPersyaratan: 'skp' },
    });
    const mark = { id: skp.id, hasil: 'perlu_perbaikan', catatan: 'SKP buram' };
    await expectOk(put(staff, `/api/verifikasi/${id}/pemeriksaan`, { pemeriksaan: [mark] }));
    await expectOk(post(staff, `/api/verifikasi/${id}/keputusan`, { hasil: 'tms' }));
    expect(await tracked()).toMatchObject({
      usulan: { statusKey: 'perbaikan', hasilVerifikasi: 'tms' },
      flaggedBerkas: [{ catatan: 'SKP buram' }],
    });

    // 3. The pegawai may not fix it; the Admin replaces the file and resubmits
    expect((await postForm(agent, `/api/pengajuan/${id}`, DATA)).status).toBe(403);
    expect((await post(agent, `/api/pengajuan/${id}/kirim-ulang`)).status).toBe(403);
    const newSkp = { 'berkas[skp]': { name: 'skp-baru.pdf' } };
    await expectOk(postForm(adminAgent, `/api/satker/usulan/${id}`, DATA, newSkp));
    await expectOk(post(adminAgent, `/api/satker/usulan/${id}/kirim-ulang`));
    expect(await tracked()).toMatchObject({ usulan: { statusKey: 'verifikasi' } });

    // 4. Tim JF decides MS
    await expectOk(post(staff, `/api/verifikasi/${id}/keputusan`, { hasil: 'ms' }));
    for (const as of [adminAgent, agent]) await as.get(`/api/files/surat/${id}`).expect(403);

    // 5. The surat is uploaded; the Admin and the pegawai download it
    const surat = { surat: { content: '%PDF-1.4 surat' } };
    await expectOk(postForm(staff, `/api/monitoring/${id}/tetapkan`, {}, surat));
    for (const as of [adminAgent, agent]) {
      const file = await as.get(`/api/files/surat/${id}?mode=download`).expect(200);
      expect(String(file.body)).toBe('%PDF-1.4 surat');
      expect(file.headers['content-disposition']).toContain(`surat-usulan-${pegawai.nip}.pdf`);
      await as.get(`/api/files/sertifikat/${id}`).expect(403);
    }

    // 6. The sertifikat is uploaded; both download it
    const sertifikat = { sertifikat: { content: '%PDF-1.4 sertifikat' } };
    await expectOk(postForm(staff, `/api/monitoring/${id}/selesaikan`, {}, sertifikat));
    expect(await tracked()).toMatchObject({ progress: 100, sertifikat: { uploaded: true } });
    for (const as of [adminAgent, agent]) {
      const file = await as.get(`/api/files/sertifikat/${id}?mode=download`).expect(200);
      expect(String(file.body)).toBe('%PDF-1.4 sertifikat');
    }
    const own = await agent.get(`/api/pelacakan/${id}`).expect(200);
    expect(own.body).toMatchObject({ detail: { progress: 100 }, canFix: false });

    const logs = await prisma.usulanStatusLog.findMany({
      where: { usulanId: id },
      orderBy: { id: 'asc' },
    });
    expect(logs.map((log) => [log.fromStatus, log.toStatus, log.actorId])).toEqual([
      [null, 'verifikasi', admin.id],
      ['verifikasi', 'perbaikan', timJf.id],
      ['perbaikan', 'verifikasi', admin.id],
      ['verifikasi', 'disetujui', timJf.id],
      ['disetujui', 'ditetapkan', timJf.id],
      ['ditetapkan', 'selesai', timJf.id],
    ]);
    expect(storedFiles()).toHaveLength(filesBefore + 10);
  });
});
