import {
  BERKAS_PERSYARATAN,
  JABATAN_FUNGSIONAL,
  JENIS_USULAN,
  type StatusKey,
} from '../src/common/domain';
import { FileStorage } from '../src/files/file-storage.service';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { UsulanFormView } from '../src/usulan/usulan-form.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulanWithFiles,
  newAgent,
  post,
  postForm,
  signedIn,
  storedFiles,
  type Agent,
  type TestApp,
  type TestFile,
} from './support/app';

const KEYS = Object.keys(BERKAS_PERSYARATAN);
const DATA = {
  aksi: 'simpan',
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
  nomorSurat: '001/TEST/2026',
  halSurat: 'Permohonan UKOM',
  satuanKerja: 'BPS Provinsi Uji',
};
const MB = 1024 * 1024;

const berkas = (keys: string[]): Record<string, TestFile> =>
  Object.fromEntries(keys.map((key) => [`berkas[${key}]`, { name: `${key}.pdf` }]));
const pdfOf = (size: number) => Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(size - 5)]);

type PengajuanView = UsulanFormView & { submittedByOther: boolean; previousSelesai: boolean };

describe('Pengajuan Usulan (PRD 5.3)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let pegawai: User;
  let agent: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    pegawai = await createUser(app, { unitKerja: 'BPS RI Pusat' });
    agent = await signedIn(app, pegawai);
  });
  afterEach(() => jest.restoreAllMocks());

  const view = async (as = agent) =>
    (await as.get('/api/pengajuan').expect(200)).body as PengajuanView;
  const usulanOf = (user = pegawai) =>
    prisma.usulan.findFirstOrThrow({
      where: { userId: user.id },
      orderBy: { id: 'desc' },
      include: { berkas: true, statusLogs: true },
    });
  const countOf = (user = pegawai) => prisma.usulan.count({ where: { userId: user.id } });

  it('FR-PU-2 offers the fixed lists and prefills satuan kerja from unit kerja', async () => {
    expect([JABATAN_FUNGSIONAL.length, JENIS_USULAN.length]).toEqual([33, 4]);
    expect(await view()).toMatchObject({
      usulan: null,
      form: { satuanKerja: 'BPS RI Pusat', nomorSurat: '' },
      identity: { name: pegawai.name, nip: pegawai.nip, email: pegawai.email },
      jabatanFungsionalList: JABATAN_FUNGSIONAL,
      jenisUsulanList: JENIS_USULAN,
      submittedByOther: false,
      previousSelesai: false,
    });
  });

  it('FR-PU-2 takes the identity from the account and ignores posted values', async () => {
    const response = await postForm(agent, '/api/pengajuan', {
      ...DATA,
      nip: '999999999999999999',
      namaLengkap: 'Nama Palsu',
      email: 'palsu@example.test',
      statusKey: 'selesai',
      submittedById: '1',
    });
    expect([response.status, response.body]).toEqual([
      200,
      { message: 'Data dan berkas usulan berhasil disimpan.' },
    ]);
    expect(await usulanOf()).toMatchObject({
      namaLengkap: pegawai.name,
      nip: pegawai.nip,
      email: pegawai.email,
      jabatanFungsional: 'Statistisi',
      satuanKerja: 'BPS Provinsi Uji',
      statusKey: null,
      userId: pegawai.id,
      submittedById: pegawai.id,
    });
  });

  it('FR-PU-2 validates every field, with Indonesian messages', async () => {
    const empty = await postForm(agent, '/api/pengajuan', { nomorSurat: '   ' });
    expect([empty.status, empty.body]).toMatchObject([
      422,
      {
        errors: {
          nomorSurat: ['Nomor Surat wajib diisi.'],
          halSurat: ['Hal Surat wajib diisi.'],
          satuanKerja: ['Satuan Kerja wajib diisi.'],
          jabatanFungsional: ['Jabatan Fungsional wajib dipilih.'],
          jenisUsulan: ['Jenis Usulan wajib dipilih.'],
        },
      },
    ]);

    const wrong = await postForm(agent, '/api/pengajuan', {
      aksi: 'lainnya',
      nomorSurat: 'x'.repeat(201),
      halSurat: 'x'.repeat(301),
      satuanKerja: 'x'.repeat(201),
      jabatanFungsional: 'Astronaut',
      jenisUsulan: 'Lainnya',
    });
    expect([wrong.status, (wrong.body as { errors: object }).errors]).toEqual([
      422,
      {
        aksi: ['Aksi tidak valid.'],
        nomorSurat: ['Nomor Surat maksimal 200 karakter.'],
        halSurat: ['Hal Surat maksimal 300 karakter.'],
        satuanKerja: ['Satuan Kerja maksimal 200 karakter.'],
        jabatanFungsional: ['Jabatan Fungsional tidak valid.'],
        jenisUsulan: ['Jenis Usulan tidak valid.'],
      },
    ]);
    expect(await countOf()).toBe(0);

    const max = { nomorSurat: 'x'.repeat(200), halSurat: 'x'.repeat(300) };
    const ok = await postForm(agent, '/api/pengajuan', { ...DATA, ...max });
    expect(ok.status).toBe(200);
  });

  it.each<[string, TestFile]>([
    ['extension', { name: 'skp.docx' }],
    ['MIME type', { type: 'image/jpeg' }],
    ['header', { content: 'PK bukan PDF' }],
    ['empty file', { content: '' }],
  ])('FR-PU-3 refuses a file that is no PDF by its %s', async (_, file) => {
    const before = storedFiles();
    const response = await postForm(agent, '/api/pengajuan', DATA, {
      'berkas[skp]': file,
      'berkas[dupak]': {},
    });
    expect([response.status, response.body]).toEqual([
      422,
      {
        message: 'Berkas harus berformat PDF.',
        errors: { 'berkas.skp': ['Berkas harus berformat PDF.'] },
      },
    ]);
    expect(await countOf()).toBe(0);
    expect(storedFiles()).toEqual(before);
  });

  it('FR-PU-3 accepts 5 MB and refuses one byte more', async () => {
    const before = storedFiles();
    const tooBig = await postForm(agent, '/api/pengajuan', DATA, {
      'berkas[skp]': { content: pdfOf(5 * MB + 1) },
    });
    const message = 'Ukuran berkas maksimal 5 MB.';
    expect([tooBig.status, tooBig.body]).toEqual([
      422,
      { message, errors: { 'berkas.skp': [message] } },
    ]);
    expect(storedFiles()).toEqual(before);

    const fits = await postForm(agent, '/api/pengajuan', DATA, {
      'berkas[skp]': { content: pdfOf(5 * MB) },
    });
    expect(fits.status).toBe(200);
  });

  it('FR-PU-3 stores files privately under random names and ignores unknown slots', async () => {
    const before = storedFiles();
    const response = await postForm(agent, '/api/pengajuan', DATA, {
      'berkas[skp]': { name: 'SKP Saya — é.PDF' },
      'berkas[lainnya]': {},
      'berkas[__proto__]': {},
    });
    expect(response.status).toBe(200);

    const { berkas: rows } = await usulanOf();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      jenisPersyaratan: 'skp',
      originalName: 'SKP Saya — é.PDF',
      mime: 'application/pdf',
      size: 12,
    });
    expect(rows[0].filePath).toMatch(/^usulan\/[0-9a-f-]{36}\.pdf$/);
    expect(storedFiles().filter((path) => !before.includes(path))).toEqual([rows[0].filePath]);
    await agent.get(`/${rows[0].filePath}`).expect(404);
  });

  it('FR-PU-3 clears the review of a replaced file and deletes the old file', async () => {
    const { id } = await createUsulanWithFiles(app, pegawai, 'perbaikan');
    await prisma.usulanBerkas.updateMany({
      where: { usulanId: id },
      data: { pemeriksaan: 'perlu_perbaikan', catatan: 'Buram' },
    });
    const before = (await usulanOf()).berkas;

    const response = await postForm(agent, '/api/pengajuan', DATA, berkas(['skp']));
    expect(response.status).toBe(200);

    const after = (await usulanOf()).berkas;
    expect(after).toHaveLength(8);
    for (const old of before) {
      const now = after.find((row) => row.id === old.id)!;
      const replaced = old.jenisPersyaratan === 'skp';
      expect(now.pemeriksaan).toBe(replaced ? null : 'perlu_perbaikan');
      expect(now.catatan).toBe(replaced ? null : 'Buram');
      expect(now.filePath === old.filePath).toBe(!replaced);
      expect(storedFiles()).toContain(now.filePath);
      expect(storedFiles().includes(old.filePath)).toBe(!replaced);
    }
  });

  it('FR-PU-3 removes new files and keeps the old ones when the save fails', async () => {
    await createUsulanWithFiles(app, pegawai, null);
    const files = storedFiles();
    const rows = (await usulanOf()).berkas;

    // Another request submits the proposal after this one has loaded it
    const storage = app.get(FileStorage);
    const save = storage.save.bind(storage);
    let written: string[] = [];
    jest.spyOn(storage, 'save').mockImplementation(async (folder, contents) => {
      written = await save(folder, contents);
      expect(storedFiles()).toEqual(expect.arrayContaining(written));
      await prisma.usulan.updateMany({
        where: { userId: pegawai.id },
        data: { statusKey: 'verifikasi' },
      });
      return written;
    });

    const response = await postForm(agent, '/api/pengajuan', DATA, berkas(['skp', 'dupak']));
    expect([response.status, response.body]).toEqual([
      422,
      { message: 'Usulan Anda sedang diproses dan tidak dapat diubah.' },
    ]);
    expect(written).toHaveLength(2);
    expect(storedFiles()).toEqual(files);
    expect((await usulanOf()).berkas).toEqual(rows);
    expect((await usulanOf()).nomorSurat).toBe('001/TEST');
  });

  it('FR-PU-3 deletes replaced files only after the commit', async () => {
    await createUsulanWithFiles(app, pegawai, null);
    const old = (await usulanOf()).berkas.find((row) => row.jenisPersyaratan === 'skp')!;
    const storage = app.get(FileStorage);
    const remove = storage.remove.bind(storage);
    const spy = jest.spyOn(storage, 'remove').mockImplementation(async (paths) => {
      // A plain query waits for an open transaction, so it would time out here before the commit
      const now = await prisma.usulanBerkas.findUniqueOrThrow({ where: { id: old.id } });
      expect(now.filePath).not.toBe(old.filePath);
      await remove(paths);
    });

    const response = await postForm(agent, '/api/pengajuan', DATA, berkas(['skp']));
    expect(response.status).toBe(200);
    expect(spy.mock.calls).toEqual([[[old.filePath]]]);
  });

  it('FR-PU-4 refuses an incomplete submission, lists what is missing and keeps the draft', async () => {
    const response = await postForm(
      agent,
      '/api/pengajuan',
      { ...DATA, aksi: 'kirim' },
      berkas(KEYS.filter((key) => key !== 'dupak')),
    );
    expect([response.status, response.body]).toEqual([
      422,
      {
        message:
          'Usulan belum dapat dikirim. Berkas yang belum diunggah: DUPAK / Bukti Capaian Angka Kredit Terakhir.',
      },
    ]);

    const usulan = await usulanOf();
    expect([usulan.statusKey, usulan.berkas.length, usulan.statusLogs.length]).toEqual([
      null,
      7,
      0,
    ]);
    for (const { filePath } of usulan.berkas) expect(storedFiles()).toContain(filePath);
  });

  it('FR-PU-4 saves in steps, then submits with one log', async () => {
    await postForm(agent, '/api/pengajuan', DATA, berkas(KEYS.slice(0, 4)));
    const response = await postForm(
      agent,
      '/api/pengajuan',
      { ...DATA, aksi: 'kirim' },
      berkas(KEYS.slice(4)),
    );
    expect([response.status, response.body]).toEqual([
      200,
      { message: 'Usulan berhasil dikirim! Pantau statusnya di halaman ini.' },
    ]);

    const usulan = await usulanOf();
    expect(await countOf()).toBe(1);
    expect(usulan.berkas).toHaveLength(8);
    expect(usulan.submittedAt).not.toBeNull();
    expect(usulan.statusKey).toBe('verifikasi');
    expect(usulan.statusLogs).toMatchObject([
      { fromStatus: null, toStatus: 'verifikasi', actorId: pegawai.id },
    ]);
  });

  it.each<StatusKey>(['verifikasi', 'disetujui', 'ditetapkan'])(
    'FR-PU-5 is read-only in %s, with the files',
    async (status) => {
      await createUsulanWithFiles(app, pegawai, status);
      const before = await usulanOf();
      const files = storedFiles();

      const response = await postForm(agent, '/api/pengajuan', DATA, berkas(['skp']));
      expect([response.status, response.body]).toEqual([
        422,
        { message: 'Usulan Anda sedang diproses dan tidak dapat diubah.' },
      ]);
      expect(await usulanOf()).toEqual(before);
      expect(storedFiles()).toEqual(files);

      const page = await view();
      expect(page.form).toBeNull();
      expect(page.usulan?.statusKey).toBe(status);
      expect(page.berkas?.every((slot) => slot.file !== null)).toBe(true);
    },
  );

  it('FR-PU-5 shows catatan and flagged files in perbaikan, then saves and resubmits', async () => {
    const { id } = await createUsulanWithFiles(app, pegawai, 'perbaikan', { catatan: 'Ganti SKP' });
    await prisma.usulanBerkas.updateMany({
      where: { usulanId: id, jenisPersyaratan: 'skp' },
      data: { pemeriksaan: 'perlu_perbaikan', catatan: 'Buram' },
    });

    const page = await view();
    expect(page.usulan).toMatchObject({ statusKey: 'perbaikan', catatan: 'Ganti SKP' });
    expect(page.form).not.toBeNull();
    expect(page.berkas?.filter((slot) => slot.file?.perluPerbaikan)).toMatchObject([
      { key: 'skp', file: { catatan: 'Buram' } },
    ]);

    // "Kirim Usulan" is for drafts only
    const kirim = await postForm(agent, '/api/pengajuan', { ...DATA, aksi: 'kirim' });
    expect([kirim.status, kirim.body]).toEqual([
      422,
      { message: 'Gunakan tombol "Kirim ulang" untuk mengirim perbaikan.' },
    ]);

    const simpan = await postForm(agent, '/api/pengajuan', { ...DATA, nomorSurat: '002/BARU' });
    expect(simpan.status).toBe(200);
    expect(await usulanOf()).toMatchObject({ nomorSurat: '002/BARU', statusKey: 'perbaikan' });

    const resubmit = await post(agent, '/api/pengajuan/kirim-ulang');
    expect([resubmit.status, resubmit.body]).toEqual([
      200,
      { message: 'Usulan berhasil dikirim ulang dan menunggu verifikasi.' },
    ]);
    const usulan = await usulanOf();
    expect(usulan.statusKey).toBe('verifikasi');
    expect(usulan.statusLogs).toMatchObject([{ fromStatus: 'perbaikan', toStatus: 'verifikasi' }]);
  });

  it('FR-PU-5 refuses kirim-ulang outside perbaikan and with missing files', async () => {
    const message = 'Kirim ulang hanya dapat dilakukan saat status Perbaikan.';
    const nothing = await post(agent, '/api/pengajuan/kirim-ulang');
    expect([nothing.status, nothing.body]).toEqual([422, { message }]);

    const { id } = await createUsulanWithFiles(app, pegawai, 'verifikasi');
    const submitted = await post(agent, '/api/pengajuan/kirim-ulang');
    expect([submitted.status, submitted.body]).toEqual([422, { message }]);

    await prisma.usulan.update({ where: { id }, data: { statusKey: 'perbaikan' } });
    await prisma.usulanBerkas.deleteMany({ where: { usulanId: id, jenisPersyaratan: 'skp' } });
    const incomplete = await post(agent, '/api/pengajuan/kirim-ulang');
    expect(incomplete.status).toBe(422);
    expect((incomplete.body as { message: string }).message).toContain('Penilaian Kinerja');
    expect((await usulanOf()).statusLogs).toEqual([]);
  });

  it('FR-PU-6 allows a new proposal only after the previous one is selesai', async () => {
    const { id } = await createUsulanWithFiles(app, pegawai, 'disetujui');
    expect((await postForm(agent, '/api/pengajuan', DATA)).status).toBe(422);
    expect(await countOf()).toBe(1);

    await prisma.usulan.update({ where: { id }, data: { statusKey: 'selesai' } });
    expect(await view()).toMatchObject({ usulan: null, previousSelesai: true });
    expect((await postForm(agent, '/api/pengajuan', DATA)).status).toBe(200);
    expect(await countOf()).toBe(2);
    expect((await usulanOf()).statusKey).toBeNull();
  });

  it('FR-PU-6 creates one proposal when two requests arrive together', async () => {
    const responses = await Promise.all([
      postForm(agent, '/api/pengajuan', DATA, berkas(['skp'])),
      postForm(agent, '/api/pengajuan', DATA, berkas(['skp'])),
    ]);
    // The second one either updates the new draft or is refused; its files are never orphans
    expect(responses.map((response) => response.status)).toContain(200);
    expect(await countOf()).toBe(1);
    const inUse = await prisma.usulanBerkas.findMany({ select: { filePath: true } });
    const paths = inUse.map((row) => row.filePath);
    const orphans = storedFiles().filter(
      (path) => !path.startsWith('usulan/uji/') && !paths.includes(path),
    );
    expect(orphans).toEqual([]);
  });

  it('FR-PU-6 makes a proposal of an Admin Satker read-only, and hides the files of its draft', async () => {
    const admin = await createUser(app, ACTORS.admin_satker);
    const { id } = await createUsulanWithFiles(app, pegawai, null, { submittedById: admin.id });
    const draft = await view();
    expect(draft).toMatchObject({ submittedByOther: true, form: null, berkas: null });

    await prisma.usulan.update({ where: { id }, data: { statusKey: 'perbaikan' } });
    const fix = await view();
    expect([fix.form, fix.berkas?.length]).toEqual([null, 8]);

    const before = await usulanOf();
    const message = 'Hanya pengaju usulan yang dapat melakukan tindakan ini.';
    const store = await postForm(agent, '/api/pengajuan', DATA, berkas(['skp']));
    expect([store.status, store.body]).toEqual([403, { message }]);
    const resubmit = await post(agent, '/api/pengajuan/kirim-ulang');
    expect([resubmit.status, resubmit.body]).toEqual([403, { message }]);
    expect(await usulanOf()).toEqual(before);
  });

  describe('access', () => {
    const DAERAH =
      'Pegawai satuan kerja Provinsi atau Kabupaten/Kota tidak dapat mengajukan usulan sendiri. Usulan diajukan oleh Admin Satuan Kerja Provinsi; pantau progresnya di menu Pelacakan Status.';
    const KOSONG = 'Data satuan kerja Anda belum diisi. Hubungi Super Admin.';
    const ROLE = 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.';

    it.each<[string, Parameters<typeof createUser>[1], string]>([
      ['FR-SATKER-6 pegawai provinsi', ACTORS.pegawai_daerah, DAERAH],
      [
        'FR-SATKER-6 pegawai kabkota',
        { satkerTipe: 'kabkota', satkerKode: '3273', provinsiKode: '32' },
        DAERAH,
      ],
      ['FR-SATKER-6 pegawai without satker', ACTORS.pegawai_tanpa_satker, KOSONG],
      ['FR-RBAC-3 admin_satker', ACTORS.admin_satker, ROLE],
      ['FR-RBAC-3 tim_jf', ACTORS.tim_jf, ROLE],
      ['FR-RBAC-3 super_admin', ACTORS.super_admin, ROLE],
    ])('%s gets 403 everywhere and nothing is written', async (_, data, message) => {
      const user = await createUser(app, data);
      const denied = await signedIn(app, user);
      const files = storedFiles();

      const me = await denied.get('/api/auth/me').expect(200);
      expect(me.body).toMatchObject({ user: { canSubmitUsulan: false, submitDenied: message } });

      const responses = [
        await denied.get('/api/pengajuan'),
        await postForm(denied, '/api/pengajuan', { ...DATA, aksi: 'kirim' }, berkas(KEYS)),
        await post(denied, '/api/pengajuan/kirim-ulang'),
        await post(denied, '/api/pengajuan/sinkron'),
      ];
      for (const response of responses) {
        expect([response.status, response.body]).toEqual([403, { message }]);
      }
      expect(await countOf(user)).toBe(0);
      expect(storedFiles()).toEqual(files);
      expect(await prisma.user.findUnique({ where: { id: user.id } })).toEqual(user);
    });

    it('FR-SATKER-6 lets a Pegawai Daerah finish their own active proposal, then blocks', async () => {
      const user = await createUser(app, ACTORS.pegawai_daerah);
      const daerah = await signedIn(app, user);
      const { id } = await createUsulanWithFiles(app, user, 'perbaikan');

      expect((await view(daerah)).form).not.toBeNull();
      expect((await postForm(daerah, '/api/pengajuan', DATA, berkas(['skp']))).status).toBe(200);
      expect((await post(daerah, '/api/pengajuan/kirim-ulang')).status).toBe(200);
      expect((await usulanOf(user)).statusKey).toBe('verifikasi');

      await prisma.usulan.update({ where: { id }, data: { statusKey: 'selesai' } });
      await daerah.get('/api/pengajuan').expect(403);
      expect((await postForm(daerah, '/api/pengajuan', DATA)).status).toBe(403);
      expect(await countOf(user)).toBe(1);
    });

    it('FR-SATKER-6 blocks a Pegawai Daerah whose proposal an Admin Satker submitted', async () => {
      const user = await createUser(app, ACTORS.pegawai_daerah);
      const admin = await createUser(app, ACTORS.admin_satker);
      await createUsulanWithFiles(app, user, 'perbaikan', { submittedById: admin.id });
      const daerah = await signedIn(app, user);

      await daerah.get('/api/pengajuan').expect(403);
      expect((await post(daerah, '/api/pengajuan/kirim-ulang')).status).toBe(403);
      expect((await usulanOf(user)).statusKey).toBe('perbaikan');
    });

    it('FR-SATKER-7 lets a Pegawai Pusat submit', async () => {
      const response = await postForm(
        agent,
        '/api/pengajuan',
        { ...DATA, aksi: 'kirim' },
        berkas(KEYS),
      );
      expect(response.status).toBe(200);
      expect((await usulanOf()).submittedById).toBe(pegawai.id);
    });

    it('answers 401 to guests and 403 without the CSRF token', async () => {
      const guest = newAgent(app);
      await guest.get('/api/pengajuan').expect(401);
      expect((await postForm(guest, '/api/pengajuan', DATA)).status).toBe(401);
      await agent.post('/api/pengajuan').field(DATA).expect(403);
      expect(await countOf()).toBe(0);
    });

    it('answers 400 to a broken multipart body', async () => {
      const token = await agent.get('/api/auth/csrf');
      const response = await agent
        .post('/api/pengajuan')
        .set('X-CSRF-Token', (token.body as { csrfToken: string }).csrfToken)
        .set('Content-Type', 'multipart/form-data; boundary=x')
        .send('--x\r\nContent-Disposition: form-data; name="aksi"\r\n\r\nsimpan');
      expect([response.status, response.body]).toEqual([
        400,
        { message: 'Permintaan tidak valid.' },
      ]);
    });

    it('PRD 7 allows 20 uploads per minute per user', async () => {
      for (let i = 0; i < 20; i += 1) {
        expect((await postForm(agent, '/api/pengajuan', DATA)).status).toBe(200);
      }
      const response = await postForm(agent, '/api/pengajuan', DATA);
      expect([response.status, response.body]).toEqual([
        429,
        { message: 'Terlalu banyak unggahan. Coba lagi dalam satu menit.' },
      ]);

      const other = await signedIn(app, await createUser(app));
      expect((await postForm(other, '/api/pengajuan', DATA)).status).toBe(200);
    });
  });
});
