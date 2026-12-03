import type { StatusKey } from '../src/common/domain';
import type { User, Usulan } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { UsulanList } from '../src/usulan/usulan-list.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  createUsulanWithFiles,
  newAgent,
  post,
  put,
  signedIn,
  type Agent,
  type TestApp,
} from './support/app';

describe('Verifikasi Berkas Usulan Pegawai (PRD 5.5)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let timJf: User;
  let staff: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    timJf = await createUser(app, ACTORS.tim_jf);
    staff = await signedIn(app, timJf);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.usulan.deleteMany();
  });

  const usulanAt = async (status: StatusKey | null, name = 'Pegawai Uji') =>
    createUsulan(app, await createUser(app, { name }), status);
  const list = async (query = '') =>
    (await staff.get(`/api/verifikasi${query}`).expect(200)).body as UsulanList;
  const names = async (query = '') => (await list(query)).data.map((item) => item.namaLengkap);
  const berkasOf = (usulan: Usulan) =>
    prisma.usulanBerkas.findMany({ where: { usulanId: usulan.id }, orderBy: { id: 'asc' } });
  const usulanNow = ({ id }: Usulan) => prisma.usulan.findUniqueOrThrow({ where: { id } });

  describe('list', () => {
    it('FR-VB-1 shows submitted proposals, newest submittedAt first, without drafts', async () => {
      for (const day of [2, 3, 1]) {
        const pegawai = await createUser(app, { name: `Hari ${day}` });
        await createUsulan(app, pegawai, 'verifikasi', {
          submittedAt: new Date(Date.UTC(2026, 10, day)),
        });
      }
      await usulanAt(null, 'Draf Saja');
      expect(await names()).toEqual(['Hari 3', 'Hari 2', 'Hari 1']);
    });

    it('FR-VB-1 combines the status filter with the NIP or name search', async () => {
      const andi = await usulanAt('verifikasi', 'Andi Wijaya');
      await usulanAt('disetujui', 'Andi Saputra');
      await usulanAt('verifikasi', 'Budi Santoso');

      expect((await names('?status=verifikasi')).sort()).toEqual(['Andi Wijaya', 'Budi Santoso']);
      expect((await names('?q=andi')).sort()).toEqual(['Andi Saputra', 'Andi Wijaya']);
      expect(await names('?q=Andi&status=verifikasi')).toEqual(['Andi Wijaya']);
      expect(await names(`?q=%20${andi.nip}%20`)).toEqual(['Andi Wijaya']);
      expect(await names('?q=tidak-ada')).toEqual([]);
    });

    it('FR-VB-1 has 15 per page; a page that does not exist gives the nearest one', async () => {
      for (let i = 0; i < 17; i++) await usulanAt('verifikasi');
      const first = await list();
      expect(first.data).toHaveLength(15);
      expect(first.meta).toEqual({ page: 1, perPage: 15, total: 17 });

      const second = await list('?page=2');
      expect(second.data).toHaveLength(2);
      const ids = [...first.data, ...second.data].map((item) => item.id);
      expect(new Set(ids).size).toBe(17);

      expect((await list('?page=9')).meta.page).toBe(2);
      for (const page of ['0', '-1', 'x', '']) {
        expect((await list(`?page=${page}`)).meta.page).toBe(1);
      }
      // Repeated parameters are ignored
      const repeated = await list('?page=2&page=2&q=a&q=b&status=selesai&status=selesai');
      expect(repeated.meta).toMatchObject({ page: 1, total: 17 });
    });
  });

  describe('FR-SATKER-18', () => {
    let jabar: User;

    beforeEach(async () => {
      const pusat = await createUser(app, { name: 'Pegawai Pusat' });
      await createUsulan(app, pusat, 'verifikasi');
      const admin32 = await createUser(app, { ...ACTORS.admin_satker, name: 'Admin Jabar' });
      jabar = await createUser(app, { ...ACTORS.pegawai_daerah, name: 'Pegawai Jabar' });
      await createUsulan(app, jabar, 'verifikasi', { submittedById: admin32.id });
      const kota = await createUser(app, {
        name: 'Pegawai Kota Jateng',
        satkerTipe: 'kabkota',
        satkerKode: '3374',
        provinsiKode: '33',
      });
      await createUsulan(app, kota, 'perbaikan', { submittedById: admin32.id });
    });

    it('shows "Diajukan oleh" in the list and the detail', async () => {
      const { data } = await list();
      const shown = Object.fromEntries(data.map((i) => [i.namaLengkap, i.diajukanOleh]));
      expect(shown).toEqual({
        'Pegawai Pusat': 'Mandiri',
        'Pegawai Jabar': 'Admin Jabar (Admin Satuan Kerja Provinsi)',
        'Pegawai Kota Jateng': 'Admin Jabar (Admin Satuan Kerja Provinsi)',
      });
      const { id } = data.find((item) => item.namaLengkap === 'Pegawai Jabar')!;
      const detail = await staff.get(`/api/verifikasi/${id}`).expect(200);
      expect(detail.body).toMatchObject({
        usulan: { diajukanOleh: 'Admin Jabar (Admin Satuan Kerja Provinsi)' },
      });
    });

    it.each([
      ['?satker=provinsi&provinsi=32', ['Pegawai Jabar']],
      ['?provinsi=33', ['Pegawai Kota Jateng']],
      ['?satker=pusat', ['Pegawai Pusat']],
      ['?provinsi=33&status=verifikasi', []],
      ['?satker=provinsi&q=Jabar', ['Pegawai Jabar']],
      // Unknown values are ignored
      [
        '?satker=lain&provinsi=99&status=toString',
        ['Pegawai Jabar', 'Pegawai Kota Jateng', 'Pegawai Pusat'],
      ],
    ])('filters by satker and province: %s', async (query, expected) => {
      expect((await names(query)).sort()).toEqual(expected);
    });

    it('filters by the current satker of the pegawai', async () => {
      await prisma.user.update({ where: { id: jabar.id }, data: { provinsiKode: '51' } });
      expect(await names('?provinsi=32')).toEqual([]);
      expect(await names('?provinsi=51')).toEqual(['Pegawai Jabar']);
    });

    it('gives the filter options', async () => {
      const { filters } = await list();
      expect(filters.satker.map((option) => option.label)).toEqual([
        'Pusat',
        'Provinsi',
        'Kabupaten/Kota',
      ]);
      expect(filters.provinsi).toHaveLength(38);
      expect(filters.provinsi).toContainEqual({ value: '32', label: '32 Jawa Barat' });
    });
  });

  describe('detail', () => {
    it('FR-VB-2 shows the data, all eight files and the history, and every file opens', async () => {
      const pegawai = await createUser(app, { name: 'Andi' });
      const usulan = await createUsulanWithFiles(app, pegawai, 'verifikasi');
      await post(staff, `/api/verifikasi/${usulan.id}/keputusan`, { hasil: 'ms' });

      const response = await staff.get(`/api/verifikasi/${usulan.id}`).expect(200);
      const body = response.body as {
        canReview: boolean;
        berkas: { file: { id: number; originalName: string } }[];
        logs: object[];
      };
      expect(body).toMatchObject({
        usulan: { namaLengkap: 'Andi', nomorSurat: '001/TEST', hasilVerifikasi: 'ms' },
        canReview: false,
      });
      expect(body.logs).toEqual([
        expect.objectContaining({
          from: 'Verifikasi',
          to: 'Disetujui (MS)',
          actorRole: 'Tim Pembinaan JF',
        }),
      ]);
      expect(body.berkas).toHaveLength(8);
      for (const { file } of body.berkas) {
        await staff.get(`/api/files/berkas/${file.id}?mode=preview`).expect(200);
        await staff.get(`/api/files/berkas/${file.id}?mode=download`).expect(200);
      }
      expect(JSON.stringify(body)).not.toContain('usulan/uji');
    });

    it('FR-VB-2 a draft or unknown proposal gives 404 on every route', async () => {
      const draft = await usulanAt(null);
      for (const id of [draft.id, 999_999, 'abc', '1e3']) {
        const url = `/api/verifikasi/${id}`;
        expect((await staff.get(url)).status).toBe(404);
        expect((await put(staff, `${url}/pemeriksaan`, { pemeriksaan: [] })).status).toBe(404);
        expect((await post(staff, `${url}/keputusan`, { hasil: 'ms' })).status).toBe(404);
      }
      expect((await usulanNow(draft)).statusKey).toBeNull();
    });
  });

  describe('pemeriksaan', () => {
    it('FR-VB-3 stores the mark and note per file, and clears them again', async () => {
      const usulan = await usulanAt('verifikasi');
      const [first, second, third] = await berkasOf(usulan);
      const url = `/api/verifikasi/${usulan.id}/pemeriksaan`;
      const response = await put(staff, url, {
        pemeriksaan: [
          { id: first.id, hasil: 'sesuai', catatan: '' },
          { id: second.id, hasil: 'perlu_perbaikan', catatan: ' Tanda tangan belum ada ' },
        ],
      });
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Hasil pemeriksaan berkas berhasil disimpan.' },
      ]);
      let files = await berkasOf(usulan);
      expect(files.slice(0, 2).map((file) => [file.pemeriksaan, file.catatan])).toEqual([
        ['sesuai', null],
        ['perlu_perbaikan', 'Tanda tangan belum ada'],
      ]);
      expect(files[2]).toEqual(third);
      expect((await usulanNow(usulan)).statusKey).toBe('verifikasi');

      await put(staff, url, { pemeriksaan: [{ id: second.id, hasil: null, catatan: null }] });
      files = await berkasOf(usulan);
      expect([files[1].pemeriksaan, files[1].catatan]).toEqual([null, null]);
      expect(files[0].pemeriksaan).toBe('sesuai');
    });

    it('FR-VB-3 ignores files of another proposal', async () => {
      const usulan = await usulanAt('verifikasi');
      const other = await usulanAt('verifikasi');
      const [file] = await berkasOf(other);
      const response = await put(staff, `/api/verifikasi/${usulan.id}/pemeriksaan`, {
        pemeriksaan: [{ id: file.id, hasil: 'perlu_perbaikan' }],
      });
      expect(response.status).toBe(200);
      expect((await berkasOf(other))[0]).toEqual(file);
    });

    it.each<StatusKey>(['perbaikan', 'disetujui', 'ditetapkan', 'selesai'])(
      'FR-VB-3 is refused at %s',
      async (status) => {
        const usulan = await usulanAt(status);
        const before = await berkasOf(usulan);
        const response = await put(staff, `/api/verifikasi/${usulan.id}/pemeriksaan`, {
          pemeriksaan: [{ id: before[0].id, hasil: 'sesuai' }],
        });
        expect([response.status, response.body]).toEqual([
          422,
          { message: 'Pemeriksaan berkas hanya dapat dilakukan saat status Verifikasi.' },
        ]);
        expect(await berkasOf(usulan)).toEqual(before);
      },
    );

    it('FR-VB-3 validates each entry, with the note up to 1000 characters', async () => {
      const usulan = await usulanAt('verifikasi');
      const before = await berkasOf(usulan);
      const [a, b] = before;
      const url = `/api/verifikasi/${usulan.id}/pemeriksaan`;

      const tooLong = await put(staff, url, {
        pemeriksaan: [
          { id: a.id, hasil: 'sesuai' },
          { id: b.id, catatan: 'x'.repeat(1001) },
        ],
      });
      expect([tooLong.status, tooLong.body]).toEqual([
        422,
        {
          message: 'Catatan berkas maksimal 1000 karakter.',
          errors: { 'pemeriksaan.1.catatan': ['Catatan berkas maksimal 1000 karakter.'] },
        },
      ]);
      for (const pemeriksaan of [
        undefined,
        'x',
        ['x'],
        [null],
        [{ id: 'x' }],
        [{ id: a.id, hasil: 'ok' }],
        [{ id: a.id, catatan: { a: 1 } }],
      ]) {
        const response = await put(staff, url, { pemeriksaan });
        expect([pemeriksaan, response.status]).toEqual([pemeriksaan, 422]);
      }
      expect(await berkasOf(usulan)).toEqual(before);

      const longest = { id: a.id, catatan: 'x'.repeat(1000) };
      expect((await put(staff, url, { pemeriksaan: [longest] })).status).toBe(200);
    });
  });

  describe('keputusan', () => {
    const decide = (usulan: Usulan, body: object) =>
      post(staff, `/api/verifikasi/${usulan.id}/keputusan`, body);
    const logs = ({ id }: Usulan) => prisma.usulanStatusLog.findMany({ where: { usulanId: id } });

    it('FR-VB-4 MS gives disetujui', async () => {
      const usulan = await usulanAt('verifikasi', 'Andi');
      const response = await decide(usulan, { hasil: 'ms' });
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Keputusan MS (Disetujui) untuk Andi berhasil disimpan.' },
      ]);
      expect(await usulanNow(usulan)).toMatchObject({
        statusKey: 'disetujui',
        hasilVerifikasi: 'ms',
        verifiedById: timJf.id,
      });
      expect(await logs(usulan)).toHaveLength(1);
    });

    it('FR-VB-4 TMS gives perbaikan with a catatan or a flagged file', async () => {
      const withNote = await usulanAt('verifikasi', 'Andi');
      const response = await decide(withNote, { hasil: 'tms', catatan: 'Lengkapi SKP' });
      expect(response.body).toEqual({
        message: 'Keputusan TMS (Perbaikan) untuk Andi berhasil disimpan.',
      });
      expect(await usulanNow(withNote)).toMatchObject({
        statusKey: 'perbaikan',
        hasilVerifikasi: 'tms',
        catatan: 'Lengkapi SKP',
      });

      const flagged = await usulanAt('verifikasi');
      const [file] = await berkasOf(flagged);
      await put(staff, `/api/verifikasi/${flagged.id}/pemeriksaan`, {
        pemeriksaan: [{ id: file.id, hasil: 'perlu_perbaikan' }],
      });
      expect((await decide(flagged, { hasil: 'tms' })).status).toBe(200);
      expect((await usulanNow(flagged)).statusKey).toBe('perbaikan');
    });

    it.each([
      [{ hasil: 'tms' }, 'Keputusan TMS wajib disertai catatan'],
      [{ hasil: 'tms', catatan: '   ' }, 'Keputusan TMS wajib disertai catatan'],
      [{ hasil: 'tms', catatan: 'x'.repeat(1001) }, 'Catatan maksimal 1000 karakter.'],
      [{}, 'Pilih keputusan MS atau TMS.'],
      [{ hasil: 'lain' }, 'Pilih keputusan MS atau TMS.'],
    ])('FR-VB-4 refuses an incomplete decision and changes nothing (%#)', async (body, message) => {
      const usulan = await usulanAt('verifikasi');
      const response = await decide(usulan, body);
      expect(response.status).toBe(422);
      expect((response.body as { message: string }).message).toContain(message);
      expect(await usulanNow(usulan)).toEqual(usulan);
      expect(await logs(usulan)).toEqual([]);
    });

    it.each<StatusKey>(['perbaikan', 'disetujui', 'ditetapkan', 'selesai'])(
      'FR-VB-5 refuses a decision at %s and changes nothing',
      async (status) => {
        const usulan = await usulanAt(status);
        for (const hasil of ['ms', 'tms']) {
          expect((await decide(usulan, { hasil, catatan: 'x' })).status).toBe(422);
        }
        expect(await usulanNow(usulan)).toEqual(usulan);
        expect(await logs(usulan)).toEqual([]);
      },
    );
  });

  it('FR-RBAC-1 lets Super Admin verify, and nobody outside the staff', async () => {
    const pegawai = await createUser(app);
    const usulan = await createUsulan(app, pegawai, 'verifikasi');
    const [file] = await berkasOf(usulan);
    const url = `/api/verifikasi/${usulan.id}`;
    const marks = { pemeriksaan: [{ id: file.id, hasil: 'sesuai' }] };

    const outsiders: [Agent, number][] = [
      [newAgent(app), 401],
      [await signedIn(app, pegawai), 403],
      [await signedIn(app, await createUser(app, ACTORS.admin_satker)), 403],
    ];
    for (const [agent, status] of outsiders) {
      expect((await agent.get(url)).status).toBe(status);
      expect((await put(agent, `${url}/pemeriksaan`, marks)).status).toBe(status);
      expect((await post(agent, `${url}/keputusan`, { hasil: 'ms' })).status).toBe(status);
    }
    expect(await usulanNow(usulan)).toEqual(usulan);
    expect((await berkasOf(usulan))[0]).toEqual(file);

    const superAdmin = await signedIn(app, await createUser(app, ACTORS.super_admin));
    expect((await put(superAdmin, `${url}/pemeriksaan`, marks)).status).toBe(200);
    expect((await post(superAdmin, `${url}/keputusan`, { hasil: 'ms' })).status).toBe(200);
  });

  it('PRD 9 needs the CSRF token for PUT and POST', async () => {
    const usulan = await usulanAt('verifikasi');
    const url = `/api/verifikasi/${usulan.id}`;
    await staff.put(`${url}/pemeriksaan`).send({ pemeriksaan: [] }).expect(403);
    await staff.post(`${url}/keputusan`).send({ hasil: 'ms' }).expect(403);
    expect((await usulanNow(usulan)).statusKey).toBe('verifikasi');
  });
});
