import { BERKAS_PERSYARATAN, type StatusKey } from '../src/common/domain';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { SimpegService } from '../src/simpeg/simpeg.service';
import type { UsulanFormView } from '../src/usulan/usulan-form.service';
import { UsulanStateMachine } from '../src/usulan/usulan-state-machine';
import type { TrackerDetail } from '../src/usulan/usulan-tracker.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  createUsulanWithFiles,
  newAgent,
  post,
  postForm,
  signedIn,
  storedFiles,
  storeFile,
  type Agent,
  type TestApp,
  type TestFile,
} from './support/app';

const KEYS = Object.keys(BERKAS_PERSYARATAN);
const DATA = {
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
  nomorSurat: '001/TEST/2026',
  halSurat: 'Permohonan UKOM',
  satuanKerja: 'BPS Provinsi Uji',
};
const SAMA =
  'Pegawai ini sudah memiliki usulan aktif untuk jabatan fungsional dan jenis usulan yang sama.';
const LUAR_CAKUPAN = 'Pegawai ini di luar cakupan satuan kerja Anda.';
const BUKAN_PENGAJU = 'Hanya pengaju usulan yang dapat melakukan tindakan ini.';
const ROLE_DITOLAK = 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.';

const berkas = (keys = KEYS): Record<string, TestFile> =>
  Object.fromEntries(keys.map((key) => [`berkas[${key}]`, { name: `${key}.pdf` }]));

interface List<T> {
  data: T[];
  meta: { page: number; perPage: number; total: number };
}
type Row = { id: number; statusKey: string | null; namaLengkap: string };

describe('Admin Satuan Kerja Provinsi (PRD 5.10)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let province = 40;
  let admin: User;
  let agent: Agent;
  let pegawai: User;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  // A province of its own per test, so the lists only have the pegawai of that test
  beforeEach(async () => {
    province += 1;
    admin = await createUser(app, { ...satker(), role: 'admin_satker' });
    agent = await signedIn(app, admin);
    pegawai = await createUser(app, satker());
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.SIMPEG_DRIVER;
  });

  const satker = () => ({
    satkerTipe: 'provinsi',
    satkerKode: `${province}00`,
    provinsiKode: String(province),
  });
  const otherAdmin = () => createUser(app, { ...satker(), role: 'admin_satker' });
  const get = async <T>(url: string, as = agent) => (await as.get(url).expect(200)).body as T;
  const create = (
    target: User,
    fields: Record<string, string> = {},
    files: Record<string, TestFile> = {},
  ) =>
    postForm(
      agent,
      '/api/satker/usulan',
      { ...DATA, pegawaiId: String(target.id), ...fields },
      files,
    );
  const usulanOf = (user = pegawai) =>
    prisma.usulan.findFirstOrThrow({
      where: { userId: user.id },
      orderBy: { id: 'desc' },
      include: { berkas: true, statusLogs: true },
    });
  const countOf = (user = pegawai) => prisma.usulan.count({ where: { userId: user.id } });
  const ownUsulan = (statusKey: StatusKey | null, data: object = {}, target = pegawai) =>
    createUsulan(app, target, statusKey, { submittedById: admin.id, ...data });

  describe('picker', () => {
    const picker = (query = '') =>
      get<List<{ name: string; activeCount: number }> & { provinsi: string | null }>(
        `/api/satker/pegawai${query}`,
      );

    it('FR-SATKER-8 lists the pegawai in scope by name, with search and 15 per page', async () => {
      for (let i = 10; i < 26; i++) await createUser(app, { ...satker(), name: `Citra ${i}` });
      await createUser(app, { ...satker(), satkerTipe: 'kabkota', name: 'Aan', nip: '77001' });

      const first = await picker();
      expect(first.meta).toEqual({ page: 1, perPage: 15, total: 18 });
      expect(first.data.map(({ name }) => name).slice(0, 2)).toEqual(['Aan', 'Citra 10']);
      expect((await picker('?page=2')).data).toHaveLength(3);
      expect((await picker('?page=99')).meta.page).toBe(2);
      expect((await picker('?q=citra')).meta.total).toBe(16);
      expect(await picker('?q=7700')).toMatchObject({
        data: [{ name: 'Aan', nip: '77001', satkerLabel: 'Kabupaten/Kota', activeCount: 0 }],
      });
      expect((await picker('?q=tidakada')).data).toEqual([]);
    });

    it('FR-SATKER-8 refuses everyone out of scope in every action and stores nothing', async () => {
      const targets = {
        'other province': await createUser(app, { ...satker(), provinsiKode: '33' }),
        pusat: await createUser(app, { satkerTipe: 'pusat', provinsiKode: String(province) }),
        'no satker': await createUser(app, ACTORS.pegawai_tanpa_satker),
        inactive: await createUser(app, { ...satker(), isActive: false }),
        'tim jf': await createUser(app, { ...satker(), role: 'tim_jf' }),
        'other admin': await otherAdmin(),
        self: admin,
      };
      const before = storedFiles();
      for (const [label, target] of Object.entries(targets)) {
        const responses = [
          await agent.get(`/api/satker/pegawai/${target.id}`),
          await post(agent, `/api/satker/pegawai/${target.id}/sinkron`),
          await create(target, { aksi: 'kirim' }, berkas(['skp'])),
        ];
        for (const { status, body } of responses) {
          expect([label, status, body]).toEqual([label, 403, { message: LUAR_CAKUPAN }]);
        }
        expect(await countOf(target)).toBe(0);
      }
      expect(storedFiles()).toEqual(before);
      expect((await picker()).data.map(({ name }) => name)).toEqual([pegawai.name]);
    });

    it('FR-SATKER-8 gives an Admin without a province an empty scope', async () => {
      await createUser(app, { satkerTipe: 'provinsi', provinsiKode: null });
      await prisma.user.update({ where: { id: admin.id }, data: { provinsiKode: null } });
      expect(await picker()).toMatchObject({ data: [], meta: { total: 0 }, provinsi: null });
      await agent.get(`/api/satker/pegawai/${pegawai.id}`).expect(403);
    });

    it('FR-SATKER-8 names the province of the Admin', async () => {
      await prisma.user.update({ where: { id: admin.id }, data: { provinsiKode: '32' } });
      expect((await picker()).provinsi).toBe('Jawa Barat');
    });

    it('answers 404 for an unknown pegawai', async () => {
      await agent.get('/api/satker/pegawai/999999').expect(404);
      await agent.get('/api/satker/pegawai/abc').expect(404);
      expect((await create({ ...pegawai, id: 999999 })).status).toBe(404);
    });
  });

  describe('create and edit', () => {
    it('FR-SATKER-8 shows the identity of the pegawai, not of the Admin', async () => {
      expect(await get(`/api/satker/pegawai/${pegawai.id}`)).toMatchObject({
        id: null,
        pegawaiId: pegawai.id,
        usulan: null,
        identity: { name: pegawai.name, nip: pegawai.nip, email: pegawai.email },
      });
    });

    it('FR-SATKER-8 sends for the pegawai, records the submitter, ignores posted identity', async () => {
      const posted = {
        aksi: 'kirim',
        namaLengkap: 'Palsu',
        nip: '000',
        email: 'palsu@example.test',
        userId: String(admin.id),
        submittedById: '1',
      };
      const response = await create(pegawai, posted, berkas());
      const usulan = await usulanOf();
      expect([response.status, response.body]).toEqual([
        200,
        {
          id: usulan.id,
          message: `Usulan ${pegawai.name} berhasil dikirim dan menunggu verifikasi.`,
        },
      ]);
      expect(usulan).toMatchObject({
        userId: pegawai.id,
        submittedById: admin.id,
        namaLengkap: pegawai.name,
        nip: pegawai.nip,
        email: pegawai.email,
        statusKey: 'verifikasi',
        statusLogs: [{ actorId: admin.id, fromStatus: null, toStatus: 'verifikasi' }],
      });
      expect(usulan.berkas).toHaveLength(8);
    });

    it('FR-SATKER-8 needs a pegawai and valid fields', async () => {
      const response = await postForm(agent, '/api/satker/usulan', { nomorSurat: 'x' });
      expect([response.status, response.body]).toMatchObject([
        422,
        { errors: { pegawaiId: ['Pegawai wajib dipilih.'], halSurat: ['Hal Surat wajib diisi.'] } },
      ]);
    });

    it('FR-SATKER-8 saves a draft and sends it only with all files', async () => {
      const saved = await create(pegawai, { aksi: 'simpan' }, berkas(['skp']));
      const { id } = saved.body as { id: number };
      expect(saved.body).toEqual({ id, message: 'Data dan berkas usulan berhasil disimpan.' });
      const url = `/api/satker/usulan/${id}`;

      const refused = await postForm(agent, url, { ...DATA, aksi: 'kirim' });
      expect(refused.status).toBe(422);
      expect((refused.body as { message: string }).message).toContain(
        'Berkas yang belum diunggah: SK CPNS / PNS,',
      );
      expect((await usulanOf()).statusKey).toBeNull();

      const sent = await postForm(agent, url, { ...DATA, aksi: 'kirim' }, berkas());
      expect(sent.status).toBe(200);
      expect((await usulanOf()).statusKey).toBe('verifikasi');
    });

    it('FR-SATKER-8 keeps the draft of a new proposal whose "Kirim" is refused', async () => {
      const refused = await create(pegawai, { aksi: 'kirim' }, berkas(['skp']));
      expect(refused.status).toBe(422);
      expect(await usulanOf()).toMatchObject({
        statusKey: null,
        berkas: [{ jenisPersyaratan: 'skp' }],
      });
    });

    it('FR-SATKER-12 edits only in draft and perbaikan; a refused save leaves no file', async () => {
      const usulan = await ownUsulan('verifikasi');
      const url = `/api/satker/usulan/${usulan.id}`;
      const before = storedFiles();
      for (const status of ['verifikasi', 'disetujui', 'ditetapkan', 'selesai']) {
        await prisma.usulan.update({ where: { id: usulan.id }, data: { statusKey: status } });
        const view = await get<UsulanFormView>(url);
        expect([status, view.form, view.berkas?.length]).toEqual([status, null, 8]);
        const changed = { ...DATA, halSurat: 'Diubah' };
        const response = await postForm(agent, url, changed, berkas(['skp']));
        expect([response.status, response.body]).toEqual([
          422,
          { message: 'Usulan ini sedang diproses dan tidak dapat diubah.' },
        ]);
      }
      expect((await usulanOf()).halSurat).toBe('Uji');
      expect(storedFiles()).toEqual(before);
    });

    it('FR-SATKER-11 finishes an own proposal also when the pegawai has left the scope', async () => {
      const usulan = await ownUsulan('perbaikan');
      await prisma.user.update({ where: { id: pegawai.id }, data: { provinsiKode: '33' } });
      const url = `/api/satker/usulan/${usulan.id}`;
      expect((await postForm(agent, url, DATA)).status).toBe(200);
      expect((await post(agent, `${url}/kirim-ulang`)).status).toBe(200);
      // But no sync and no new proposal
      expect((await post(agent, `/api/satker/pegawai/${pegawai.id}/sinkron`)).status).toBe(403);
      await prisma.usulan.update({ where: { id: usulan.id }, data: { statusKey: 'selesai' } });
      expect((await create(pegawai)).status).toBe(403);
      expect(await countOf()).toBe(1);
    });
  });

  describe('parallel proposals', () => {
    it('FR-SATKER-9 runs several, also for one pegawai, but one open per JF and jenis', async () => {
      const [b, c] = [await createUser(app, satker()), await createUser(app, satker())];
      await ownUsulan('verifikasi');
      await ownUsulan('perbaikan', {}, b);
      expect((await create(c, { aksi: 'kirim' }, berkas())).status).toBe(200);

      // Statistisi + Inpassing is open for this pegawai: refused, and its files are not stored
      const before = storedFiles();
      const sama = await create(pegawai, {}, berkas(['skp']));
      expect([sama.status, sama.body]).toEqual([422, { message: SAMA }]);
      expect(storedFiles()).toEqual(before);

      // Another jenis is a second proposal for the same pegawai
      await agent.get(`/api/satker/pegawai/${pegawai.id}`).expect(200);
      const kedua = await create(pegawai, { jenisUsulan: 'Konsultasi JF' });
      expect(kedua.status).toBe(200);
      expect(await countOf()).toBe(2);
      expect(await prisma.usulan.count({ where: { submittedById: admin.id } })).toBe(4);

      const list = await get<List<{ id: number; activeCount: number }>>('/api/satker/pegawai');
      const counts = Object.fromEntries(list.data.map(({ id, activeCount }) => [id, activeCount]));
      expect(counts).toEqual({ [pegawai.id]: 2, [b.id]: 1, [c.id]: 1 });
    });

    it('FR-SATKER-9 counts the draft of another Admin', async () => {
      await createUsulan(app, pegawai, null, { submittedById: (await otherAdmin()).id });
      expect((await create(pegawai)).body).toEqual({ message: SAMA });
      expect(await countOf()).toBe(1);
    });

    it('FR-SATKER-9 allows a new one after selesai', async () => {
      await ownUsulan('selesai');
      await agent.get(`/api/satker/pegawai/${pegawai.id}`).expect(200);
      expect((await create(pegawai)).status).toBe(200);
      expect(await countOf()).toBe(2);
    });

    it('FR-SATKER-9 creates one proposal when two Admins save at the same time', async () => {
      const second = await signedIn(app, await otherAdmin());
      const fields = { ...DATA, pegawaiId: String(pegawai.id) };
      const before = storedFiles().length;
      const responses = await Promise.all(
        [agent, second].map((as) =>
          postForm(as, '/api/satker/usulan', fields, berkas(['skp', 'dupak'])),
        ),
      );
      expect(responses.map(({ status }) => status).sort()).toEqual([200, 422]);
      expect(await countOf()).toBe(1);
      expect(storedFiles()).toHaveLength(before + 2);
    });
  });

  describe('SIMPEG sync', () => {
    const sync = () => post(agent, `/api/satker/pegawai/${pegawai.id}/sinkron`);
    const answer = (findByNip: () => Promise<object | null>) =>
      jest.spyOn(app.get(SimpegService), 'directory').mockReturnValue({ findByNip });

    it('FR-SATKER-10 updates the pegawai, not the Admin, before and after the proposal exists', async () => {
      answer(() =>
        Promise.resolve({ name: 'Nama SIMPEG', jabatan: 'Ahli Muda', unitKerja: 'BPS Kota Uji' }),
      );
      const result = {
        ok: true,
        message: 'Data Nama SIMPEG berhasil disinkronkan dengan SIMPEG/SIASN.',
        unitKerja: 'BPS Kota Uji',
        outOfScope: false,
      };
      expect((await sync()).body).toEqual(result);
      await ownUsulan(null);
      expect((await sync()).body).toEqual(result);

      const stored = await prisma.user.findUniqueOrThrow({ where: { id: pegawai.id } });
      expect(stored).toMatchObject({
        name: 'Nama SIMPEG',
        jabatan: 'Ahli Muda',
        nip: pegawai.nip,
        role: 'pegawai',
        provinsiKode: pegawai.provinsiKode,
      });
      const adminNow = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } });
      expect(adminNow.name).toBe(admin.name);
    });

    it('FR-SATKER-10 warns when it fails or the NIP is unknown, and changes nothing', async () => {
      const warning = {
        ok: false,
        message: `Sinkron SIMPEG/SIASN untuk ${pegawai.name} gagal atau data tidak ditemukan. Data akun pegawai tetap dapat dipakai.`,
        unitKerja: null,
        outOfScope: false,
      };
      expect((await sync()).body).toEqual(warning);
      answer(() => Promise.reject(new Error('timeout')));
      expect((await sync()).body).toEqual(warning);
      jest.restoreAllMocks();

      process.env.SIMPEG_DRIVER = 'siasn';
      expect((await sync()).body).toEqual({
        ...warning,
        message: 'Driver "siasn" belum dikonfigurasi. Data akun pegawai tetap dapat dipakai.',
      });
      expect(await prisma.user.findUniqueOrThrow({ where: { id: pegawai.id } })).toEqual(pegawai);
    });

    it('FR-SATKER-10 says when SIMPEG moves the pegawai out of scope', async () => {
      answer(() => Promise.resolve({ name: 'Pindah', satkerKode: '3300' }));
      expect((await sync()).body).toMatchObject({
        ok: true,
        outOfScope: true,
        message: 'Menurut SIMPEG/SIASN, Pindah kini di luar cakupan satuan kerja Anda.',
      });
      await agent.get(`/api/satker/pegawai/${pegawai.id}`).expect(403);
    });
  });

  describe('only own submissions', () => {
    it('FR-SATKER-11 the submitting Admin fixes the files and resubmits', async () => {
      const usulan = await ownUsulan('perbaikan', { catatan: 'SKP buram' });
      const skp = { usulanId: usulan.id, jenisPersyaratan: 'skp' };
      await prisma.usulanBerkas.updateMany({
        where: skp,
        data: { pemeriksaan: 'perlu_perbaikan' },
      });
      const url = `/api/satker/usulan/${usulan.id}`;
      expect(await get(url)).toMatchObject({
        usulan: { statusKey: 'perbaikan', catatan: 'SKP buram' },
        form: { nomorSurat: '001/TEST' },
        id: usulan.id,
        pegawaiId: pegawai.id,
      });

      // "Kirim" is for drafts
      expect((await postForm(agent, url, { ...DATA, aksi: 'kirim' })).status).toBe(422);
      expect((await postForm(agent, url, DATA, berkas(['skp']))).status).toBe(200);
      const replaced = await prisma.usulanBerkas.findFirstOrThrow({ where: skp });
      expect(replaced.pemeriksaan).toBeNull();

      const resent = await post(agent, `${url}/kirim-ulang`);
      expect([resent.status, resent.body]).toEqual([
        200,
        { message: `Usulan ${pegawai.name} berhasil dikirim ulang dan menunggu verifikasi.` },
      ]);
      expect((await usulanOf()).statusLogs).toMatchObject([
        { fromStatus: 'perbaikan', toStatus: 'verifikasi', actorId: admin.id },
      ]);
      const again = await post(agent, `${url}/kirim-ulang`);
      expect([again.status, again.body]).toEqual([
        422,
        { message: 'Kirim ulang hanya dapat dilakukan saat status Perbaikan.' },
      ]);
    });

    it('FR-SATKER-11, FR-SATKER-12 another Admin gets 403 everywhere and changes nothing', async () => {
      const usulan = await ownUsulan('perbaikan');
      const before = storedFiles();
      const other = await signedIn(app, await otherAdmin());
      const url = `/api/satker/usulan/${usulan.id}`;
      const responses = [
        await other.get(url),
        await postForm(other, url, { ...DATA, halSurat: 'Diubah' }, berkas(['skp'])),
        // Refused before the fields are checked
        await postForm(other, url, {}),
        await post(other, `${url}/kirim-ulang`),
        await other.get(`/api/satker/pelacakan/${usulan.id}`),
      ];
      for (const { status, body } of responses) {
        expect([status, body]).toEqual([403, { message: BUKAN_PENGAJU }]);
      }
      for (const list of ['usulan', 'pelacakan']) {
        expect((await get<List<Row>>(`/api/satker/${list}`, other)).data).toEqual([]);
      }
      expect(await usulanOf()).toMatchObject({ statusKey: 'perbaikan', halSurat: 'Uji' });
      expect(storedFiles()).toEqual(before);
    });

    it('FR-SATKER-12 does not open the own proposal of a pegawai in scope', async () => {
      const usulan = await createUsulan(app, pegawai, 'perbaikan');
      const { berkas: files } = await usulanOf();
      await agent.get(`/api/satker/usulan/${usulan.id}`).expect(403);
      await agent.get(`/api/satker/pelacakan/${usulan.id}`).expect(403);
      await agent.get(`/api/files/berkas/${files[0].id}`).expect(403);
    });

    it('FR-SATKER-11 the state machine refuses everyone but the submitter', async () => {
      const usulan = await ownUsulan('perbaikan');
      const others = [
        pegawai,
        await otherAdmin(),
        await createUser(app, ACTORS.tim_jf),
        await createUser(app, ACTORS.super_admin),
      ];
      for (const actor of others) {
        await expect(app.get(UsulanStateMachine).resubmit(usulan, actor)).rejects.toMatchObject({
          status: 403,
        });
      }
      const agentOfPegawai = await signedIn(app, pegawai);
      expect((await post(agentOfPegawai, '/api/pengajuan/kirim-ulang')).status).toBe(403);
      expect((await usulanOf()).statusKey).toBe('perbaikan');
    });

    it('FR-SATKER-12 files follow the submitter and the unlock rules', async () => {
      const usulan = await createUsulanWithFiles(app, pegawai, 'disetujui', {
        submittedById: admin.id,
        suratUsulanPath: storeFile('%PDF-1.4 surat'),
        sertifikatPath: storeFile('%PDF-1.4 sertifikat'),
      });
      const other = await signedIn(app, await otherAdmin());
      const { berkas: files } = await usulanOf();
      const paths = [`berkas/${files[0].id}`, `surat/${usulan.id}`, `sertifikat/${usulan.id}`];

      for (const [statusKey, own] of [
        ['disetujui', [200, 403, 403]],
        ['ditetapkan', [200, 200, 403]],
        ['selesai', [200, 200, 200]],
      ] as const) {
        await prisma.usulan.update({ where: { id: usulan.id }, data: { statusKey } });
        for (const [i, path] of paths.entries()) {
          const url = `/api/files/${path}`;
          const seen = [(await agent.get(url)).status, (await other.get(url)).status];
          expect([statusKey, path, seen]).toEqual([statusKey, path, [own[i], 403]]);
        }
      }
    });

    it('answers 404 for an unknown proposal', async () => {
      await agent.get('/api/satker/usulan/999999').expect(404);
      await agent.get('/api/satker/usulan/abc').expect(404);
      await agent.get('/api/satker/pelacakan/999999').expect(404);
    });
  });

  describe('lists and tracker', () => {
    const at = (day: number) => new Date(Date.UTC(2026, 10, day));
    const names = async (url: string) =>
      (await get<List<Row>>(url)).data.map(({ namaLengkap }) => namaLengkap);

    it('FR-SATKER-14 own list: drafts, filters, search, recently updated first', async () => {
      const proposals: [string, StatusKey | null, number][] = [
        ['Ana', null, 3],
        ['Beni', 'verifikasi', 1],
        ['Cici', 'selesai', 2],
      ];
      for (const [name, statusKey, day] of proposals) {
        const target = await createUser(app, { ...satker(), name });
        await ownUsulan(statusKey, { updatedAt: at(day) }, target);
      }
      await createUsulan(app, pegawai, 'verifikasi', { submittedById: (await otherAdmin()).id });

      const url = '/api/satker/usulan';
      const list = await get<List<Row> & { filters: { status: { value: string }[] } }>(url);
      expect(list.data).toMatchObject([
        { namaLengkap: 'Ana', statusKey: null, statusLabel: 'Draf', editable: true },
        { namaLengkap: 'Cici', statusKey: 'selesai', editable: false },
        { namaLengkap: 'Beni', statusKey: 'verifikasi', editable: false },
      ]);
      expect(list.filters.status).toHaveLength(6);
      expect(await names(`${url}?status=draf`)).toEqual(['Ana']);
      expect(await names(`${url}?status=selesai`)).toEqual(['Cici']);
      expect(await names(`${url}?status=lainnya`)).toHaveLength(3);
      expect(await names(`${url}?q=ben`)).toEqual(['Beni']);
      expect(await names(`${url}?q=ben&status=draf`)).toEqual([]);
    });

    it('FR-SATKER-14 tracker list: submitted only, newest sent first, with progress', async () => {
      const proposals: [string, StatusKey | null, number][] = [
        ['Ana', null, 9],
        ['Beni', 'selesai', 1],
        ['Cici', 'perbaikan', 5],
      ];
      for (const [name, statusKey, day] of proposals) {
        const target = await createUser(app, { ...satker(), name });
        await ownUsulan(statusKey, { submittedAt: statusKey && at(day) }, target);
      }
      const url = '/api/satker/pelacakan';
      expect((await get<List<Row>>(url)).data).toMatchObject([
        { namaLengkap: 'Cici', progress: 0, submittedAt: at(5).toISOString() },
        { namaLengkap: 'Beni', progress: 100 },
      ]);
      expect(await names(`${url}?status=selesai`)).toEqual(['Beni']);
      expect(await names(`${url}?status=draf`)).toEqual(['Cici', 'Beni']);
      expect(await names(`${url}?q=ci&status=selesai`)).toEqual([]);
    });

    it('FR-SATKER-14 both lists have 15 per page', async () => {
      for (let i = 0; i < 16; i++) {
        const target = await createUser(app, satker());
        await ownUsulan('verifikasi', { submittedAt: at(1) }, target);
      }
      for (const list of ['usulan', 'pelacakan']) {
        const url = `/api/satker/${list}`;
        expect(await names(url)).toHaveLength(15);
        expect(await names(`${url}?page=2`)).toHaveLength(1);
      }
    });

    it('FR-SATKER-14 detail has the tracker and timeline; a draft is 404', async () => {
      const usulan = await ownUsulan(null);
      const url = `/api/satker/pelacakan/${usulan.id}`;
      await agent.get(url).expect(404);

      const machine = app.get(UsulanStateMachine);
      const timJf = await createUser(app, ACTORS.tim_jf);
      await machine.decide(await machine.submit(usulan, admin), timJf, 'tms', 'Lengkapi SKP');
      const detail = await get<TrackerDetail>(url);
      expect(detail.usulan).toMatchObject({
        statusKey: 'perbaikan',
        catatan: 'Lengkapi SKP',
        diajukanOleh: `${admin.name} (Admin Satuan Kerja Provinsi)`,
      });
      expect(detail.logs.map((log) => [log.actorRole, log.catatan])).toEqual([
        ['Admin Satuan Kerja Provinsi', null],
        ['Tim Pembinaan JF', 'Lengkapi SKP'],
      ]);
    });
  });

  it('FR-RBAC-1 closes every action to other roles and guests', async () => {
    const usulan = await ownUsulan('perbaikan');
    const routes: ['get' | 'post', string][] = [
      ['get', `/api/satker/pegawai/${pegawai.id}`],
      ['post', `/api/satker/pegawai/${pegawai.id}/sinkron`],
      ['post', '/api/satker/usulan'],
      ['get', `/api/satker/usulan/${usulan.id}`],
      ['post', `/api/satker/usulan/${usulan.id}`],
      ['post', `/api/satker/usulan/${usulan.id}/kirim-ulang`],
      ['get', `/api/satker/pelacakan/${usulan.id}`],
    ];
    const users = [
      pegawai,
      await createUser(app, ACTORS.pegawai_pusat),
      await createUser(app, ACTORS.tim_jf),
      await createUser(app, ACTORS.super_admin),
    ];
    for (const user of users) {
      const as = await signedIn(app, user);
      for (const [method, url] of routes) {
        const response = await (method === 'get' ? as.get(url) : post(as, url));
        expect([url, response.status, response.body]).toEqual([
          url,
          403,
          { message: ROLE_DITOLAK },
        ]);
      }
    }
    for (const [method, url] of routes) {
      const guest = newAgent(app);
      const { status } = await (method === 'get' ? guest.get(url) : post(guest, url));
      expect([url, status]).toEqual([url, 401]);
    }
  });

  it('PRD 7 limits the uploads to 20 per minute per Admin', async () => {
    const url = `/api/satker/usulan/${(await ownUsulan(null)).id}`;
    const statuses = new Set<number>();
    for (let i = 0; i < 10; i++) {
      statuses.add((await postForm(agent, url, DATA)).status);
      statuses.add((await postForm(agent, '/api/satker/usulan', {})).status);
    }
    expect([...statuses]).toEqual([200, 422]);
    expect((await postForm(agent, url, DATA)).status).toBe(429);
  });
});
