import { KATEGORI_REGULASI } from '../src/common/domain';
import { FileStorage } from '../src/files/file-storage.service';
import type { User } from '../src/generated/prisma/client';
import type { RegulasiUncheckedCreateInput } from '../src/generated/prisma/models';
import { PrismaService } from '../src/prisma/prisma.service';
import { tahunMax } from '../src/regulasi/regulasi.dto';
import { REGULASI_AWAL } from '../prisma/seed-data';
import {
  ACTORS,
  createTestApp,
  createUser,
  csrf,
  del,
  newAgent,
  post,
  postForm,
  put,
  signedIn,
  storedFiles,
  storeFile,
  type Actor,
  type Agent,
  type TestApp,
  type TestFile,
} from './support/app';

const [PERKA_BPS, MENPAN_RB, BKN] = KATEGORI_REGULASI;
const ACTOR_NAMES = Object.keys(ACTORS) as Actor[];
const TIDAK_ADA = { message: 'Halaman tidak ditemukan.' };
const BELUM_TERSEDIA = { message: 'File belum tersedia.' };

interface Item {
  id: number;
  nomor: string;
  hasFile: boolean;
}
interface Group {
  kategori: string;
  items: Item[];
}

describe('Regulasi', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let agents: Record<Actor, Agent>;
  let users: Record<Actor, User>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    // New users, so no test reaches the upload limit of another
    const entries = await Promise.all(
      ACTOR_NAMES.map(async (actor) => {
        const user = await createUser(app, ACTORS[actor]);
        return [actor, user, await signedIn(app, user)] as const;
      }),
    );
    users = Object.fromEntries(entries.map(([actor, user]) => [actor, user])) as typeof users;
    agents = Object.fromEntries(entries.map(([actor, , agent]) => [actor, agent])) as typeof agents;
    await prisma.regulasi.deleteMany();
    await prisma.regulasi.createMany({ data: [...REGULASI_AWAL] });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const create = (data: Partial<RegulasiUncheckedCreateInput> = {}) =>
    prisma.regulasi.create({
      data: {
        judul: 'Pedoman Uji Regulasi',
        kategori: BKN,
        nomor: 'Perka BKN No. 99 Tahun 2026',
        tahun: 2026,
        filePath: storeFile('%PDF-1.4 regulasi'),
        ...data,
      },
    });
  const fields = (override: Record<string, string> = {}) => ({
    judul: 'Peraturan Baru JF',
    kategori: PERKA_BPS,
    nomor: 'Perka BPS No. 10 Tahun 2026',
    tahun: '2026',
    ...override,
  });
  const groups = async (agent: Agent, q?: string) => {
    const response = await agent.get('/api/regulasi').query(q === undefined ? {} : { q });
    expect(response.status).toBe(200);
    return (response.body as { data: Group[] }).data;
  };
  const numbers = (list: Group[]) => list.flatMap(({ items }) => items.map(({ nomor }) => nomor));
  const managed = async (agent: Agent, query: Record<string, unknown> = {}) => {
    const response = await agent.get('/api/admin/regulasi').query(query).expect(200);
    return response.body as {
      data: Item[];
      meta: { page: number; perPage: number; total: number };
      form: object;
    };
  };

  describe('list', () => {
    it('FR-REG-1 gives every role the categories in order, newest year first, then number', async () => {
      await create({ nomor: 'Perka BKN No. 2 Tahun 2022', tahun: 2022 });
      for (const actor of ACTOR_NAMES) {
        const list = await groups(agents[actor]);
        expect(list.map(({ kategori }) => kategori)).toEqual([PERKA_BPS, MENPAN_RB, BKN]);
        expect(list.map(({ items }) => items.map(({ nomor }) => nomor))).toEqual([
          [
            'Perka BPS No. 2 Tahun 2023',
            'Perka BPS No. 7 Tahun 2021',
            'Perka BPS No. 4 Tahun 2020',
          ],
          [
            'PermenPAN-RB No. 1 Tahun 2023',
            'PermenPAN-RB No. 13 Tahun 2019',
            'PermenPAN-RB No. 26 Tahun 2016',
          ],
          [
            'Perka BKN No. 6 Tahun 2023',
            'Perka BKN No. 11 Tahun 2022',
            'Perka BKN No. 2 Tahun 2022',
          ],
        ]);
      }
    });

    it('FR-REG-1 searches the title or the number and keeps empty categories', async () => {
      const { pegawai_pusat: agent } = agents;
      expect(numbers(await groups(agent, ' pranata komputer '))).toEqual([
        'PermenPAN-RB No. 1 Tahun 2023',
      ]);
      const list = await groups(agent, 'BKN No. 11');
      expect(list.map(({ items }) => items.length)).toEqual([0, 0, 1]);
      expect(numbers(await groups(agent, '  '))).toHaveLength(8);
      expect((await agent.get('/api/regulasi?q[a]=1').expect(200)).body).toHaveProperty('data');
    });

    it('FR-REG-1 does not tell where files are stored', async () => {
      await create();
      const [, , bkn] = await groups(agents.pegawai_pusat);
      expect(Object.keys(bkn.items[0]).sort()).toEqual([
        'hasFile',
        'id',
        'judul',
        'kategori',
        'nomor',
        'tahun',
      ]);
    });
  });

  describe('files', () => {
    it('FR-REG-1 lets every role preview and download, under the regulation number', async () => {
      const { id } = await create();
      const name = `filename="Perka-BKN-No-99-Tahun-2026.pdf"; filename*=UTF-8''Perka-BKN-No-99-Tahun-2026.pdf`;
      for (const actor of ACTOR_NAMES) {
        const preview = await agents[actor].get(`/api/regulasi/${id}/file?mode=preview`);
        expect([actor, preview.status]).toEqual([actor, 200]);
        expect((preview.body as Buffer).toString()).toBe('%PDF-1.4 regulasi');
        expect(preview.headers).toMatchObject({
          'content-type': 'application/pdf',
          'content-disposition': `inline; ${name}`,
          'x-content-type-options': 'nosniff',
          'cache-control': 'private, no-store',
        });
        const download = await agents[actor].get(`/api/regulasi/${id}/file?mode=download`);
        expect(download.headers['content-disposition']).toBe(`attachment; ${name}`);
      }
      await newAgent(app).get(`/api/regulasi/${id}/file`).expect(401);
    });

    it.each([
      [' (PERMEN) No. 1/2026: "é" ', 'PERMEN-No-1-2026.pdf'],
      ['???', null],
    ])('FR-REG-1 makes a safe download name of %j', async (nomor, expected) => {
      const { id } = await create({ nomor });
      const response = await agents.pegawai_pusat.get(`/api/regulasi/${id}/file`).expect(200);
      expect(response.headers['content-disposition']).toContain(
        `attachment; filename="${expected ?? `regulasi-${id}.pdf`}";`,
      );
    });

    it('FR-REG-3 seeded regulations have no file, and answer 404', async () => {
      const list = await groups(agents.pegawai_pusat);
      const items = list.flatMap((group) => group.items);
      expect(items).toHaveLength(8);
      expect(items.every(({ hasFile }) => !hasFile)).toBe(true);
      for (const mode of ['preview', 'download']) {
        const url = `/api/regulasi/${items[0].id}/file?mode=${mode}`;
        const response = await agents.pegawai_pusat.get(url).expect(404);
        expect(response.body).toEqual(BELUM_TERSEDIA);
      }
    });

    it('FR-REG-1 answers 404 for a file that is gone and a regulation that does not exist', async () => {
      const { id } = await create({ filePath: 'regulasi/hilang.pdf' });
      const gone = await agents.tim_jf.get(`/api/regulasi/${id}/file`).expect(404);
      expect(gone.body).toEqual(BELUM_TERSEDIA);
      for (const unknown of ['0', '99999', 'abc', '-1', '99999999999999999999']) {
        const response = await agents.tim_jf.get(`/api/regulasi/${unknown}/file`).expect(404);
        expect(response.body).toEqual(TIDAK_ADA);
      }
    });
  });

  describe('management', () => {
    it('FR-REG-2 lists 15 per page with search, and what the form accepts', async () => {
      await prisma.regulasi.createMany({
        data: Array.from({ length: 10 }, (_, i) => ({
          judul: `Uji ${i}`,
          kategori: MENPAN_RB,
          nomor: `Uji No. ${i}`,
          tahun: 2000,
        })),
      });
      const { tim_jf: agent } = agents;
      const first = await managed(agent);
      expect(first.meta).toEqual({ page: 1, perPage: 15, total: 18 });
      expect(first.data).toHaveLength(15);
      // By category name, then as in the list
      expect(first.data.slice(0, 3).map(({ nomor }) => nomor)).toEqual([
        'Perka BKN No. 6 Tahun 2023',
        'Perka BKN No. 11 Tahun 2022',
        'Perka BPS No. 2 Tahun 2023',
      ]);
      expect(first.form).toEqual({
        kategori: [PERKA_BPS, MENPAN_RB, BKN],
        tahunMin: 1945,
        tahunMax: tahunMax(),
        maxMb: 10,
      });
      const last = await managed(agent, { page: '9' });
      expect([last.meta.page, last.data.length]).toEqual([2, 3]);
      expect((await managed(agent, { q: 'uji no. 3' })).data).toHaveLength(1);
    });

    it.each<Actor>(['tim_jf', 'super_admin'])(
      'FR-REG-2 %s creates, edits, replaces the file and deletes',
      async (actor) => {
        const agent = agents[actor];
        const before = storedFiles();
        const added = () => storedFiles().filter((path) => !before.includes(path));

        const created = await postForm(agent, '/api/admin/regulasi', fields(), {
          file: { name: 'asli.pdf', content: '%PDF-1.4 lama' },
        });
        expect([created.status, created.body]).toEqual([
          200,
          { message: 'Regulasi berhasil diunggah.' },
        ]);
        const nomor = fields().nomor;
        const regulasi = await prisma.regulasi.findFirstOrThrow({ where: { nomor } });
        const { id } = regulasi;
        expect(regulasi).toMatchObject({
          judul: 'Peraturan Baru JF',
          kategori: PERKA_BPS,
          tahun: 2026,
          uploadedById: users[actor].id,
        });
        expect(regulasi.filePath).toMatch(/^regulasi\/[0-9a-f-]{36}\.pdf$/);
        expect(added()).toEqual([regulasi.filePath]);

        // Without a file the stored one stays
        const url = `/api/admin/regulasi/${id}`;
        const edited = await postForm(agent, url, fields({ judul: 'Judul Diubah' }), {}, 'put');
        expect([edited.status, edited.body]).toEqual([
          200,
          { message: 'Regulasi berhasil diperbarui.' },
        ]);
        expect(await prisma.regulasi.findUnique({ where: { id } })).toMatchObject({
          judul: 'Judul Diubah',
          filePath: regulasi.filePath,
        });

        // A replaced file is removed
        const replacement = { file: { content: '%PDF-1.4 baru' } };
        expect((await postForm(agent, url, fields(), replacement, 'put')).status).toBe(200);
        const { filePath } = await prisma.regulasi.findUniqueOrThrow({ where: { id } });
        expect(filePath).not.toBe(regulasi.filePath);
        expect(added()).toEqual([filePath]);
        const file = await agents.pegawai_pusat.get(`/api/regulasi/${id}/file`).expect(200);
        expect((file.body as Buffer).toString()).toBe('%PDF-1.4 baru');

        const removed = await del(agent, url);
        expect([removed.status, removed.body]).toEqual([
          200,
          { message: 'Regulasi berhasil dihapus.' },
        ]);
        const deleted = await prisma.regulasi.findUniqueOrThrow({ where: { id } });
        expect(deleted.deletedAt).toBeInstanceOf(Date);
        expect(deleted.filePath).toBe(filePath);
      },
    );

    it('FR-REG-2 gives a seeded regulation its first file', async () => {
      const [{ items }] = await groups(agents.tim_jf);
      const url = `/api/admin/regulasi/${items[0].id}`;
      expect((await postForm(agents.tim_jf, url, fields(), { file: {} }, 'put')).status).toBe(200);
      await agents.admin_satker.get(`/api/regulasi/${items[0].id}/file`).expect(200);
    });

    it('FR-REG-2 hides a deleted regulation and its file everywhere, also from staff', async () => {
      const regulasi = await create({ deletedAt: new Date() });
      const files = storedFiles();
      expect(files).toContain(regulasi.filePath);
      for (const actor of ACTOR_NAMES) {
        expect(numbers(await groups(agents[actor]))).not.toContain(regulasi.nomor);
        expect(numbers(await groups(agents[actor], 'No. 99'))).toEqual([]);
        for (const mode of ['preview', 'download']) {
          const url = `/api/regulasi/${regulasi.id}/file?mode=${mode}`;
          const response = await agents[actor].get(url).expect(404);
          expect(response.body).toEqual(TIDAK_ADA);
        }
      }
      for (const actor of ['tim_jf', 'super_admin'] as const) {
        expect((await managed(agents[actor])).meta.total).toBe(8);
        expect((await managed(agents[actor], { q: 'No. 99' })).data).toEqual([]);
        const url = `/api/admin/regulasi/${regulasi.id}`;
        // The refused replacement leaves no file behind
        const edited = await postForm(agents[actor], url, fields(), { file: {} }, 'put');
        expect([edited.status, edited.body]).toEqual([404, TIDAK_ADA]);
        expect((await del(agents[actor], url)).status).toBe(404);
      }
      expect(storedFiles()).toEqual(files);
      expect(await prisma.regulasi.findUnique({ where: { id: regulasi.id } })).toEqual(regulasi);
    });

    it.each<[string, Record<string, string>, TestFile | null, string, string]>([
      ['no file', {}, null, 'file', 'File PDF regulasi wajib diunggah.'],
      [
        'another file type',
        {},
        { name: 'peraturan.docx', type: 'application/msword' },
        'file',
        'File regulasi harus berformat PDF.',
      ],
      [
        'a renamed file',
        {},
        { content: 'PK bukan pdf' },
        'file',
        'File regulasi harus berformat PDF.',
      ],
      [
        'more than 10 MB',
        {},
        { content: Buffer.alloc(10 * 1024 * 1024 + 1, '%PDF-') },
        'file',
        'Ukuran file regulasi maksimal 10 MB.',
      ],
      ['no title', { judul: '  ' }, {}, 'judul', 'Judul wajib diisi.'],
      ['a long title', { judul: 'a'.repeat(301) }, {}, 'judul', 'Judul maksimal 300 karakter.'],
      ['no number', { nomor: '' }, {}, 'nomor', 'Nomor peraturan wajib diisi.'],
      [
        'a long number',
        { nomor: 'a'.repeat(201) },
        {},
        'nomor',
        'Nomor peraturan maksimal 200 karakter.',
      ],
      ['no category', { kategori: '' }, {}, 'kategori', 'Kategori wajib dipilih.'],
      [
        'an unknown category',
        { kategori: 'Peraturan Lain' },
        {},
        'kategori',
        'Kategori tidak dikenal.',
      ],
      ['no year', { tahun: '' }, {}, 'tahun', 'Tahun wajib diisi.'],
      ...['1944', String(tahunMax() + 1), '2026.5', 'abc'].map(
        (tahun): [string, Record<string, string>, TestFile, string, string] => [
          `year ${tahun}`,
          { tahun },
          {},
          'tahun',
          `Tahun harus antara 1945 dan ${tahunMax()}.`,
        ],
      ),
    ])('FR-REG-2 refuses %s and keeps no file', async (_name, override, file, field, message) => {
      const regulasi = await create();
      const files = storedFiles();
      const rows = await prisma.regulasi.findMany();
      const upload = file ? { file } : undefined;
      const answer = [422, { message, errors: { [field]: [message] } }];

      const created = await postForm(
        agents.tim_jf,
        '/api/admin/regulasi',
        fields(override),
        upload,
      );
      expect([created.status, created.body]).toEqual(answer);
      if (file) {
        const url = `/api/admin/regulasi/${regulasi.id}`;
        const edited = await postForm(agents.tim_jf, url, fields(override), upload, 'put');
        expect([edited.status, edited.body]).toEqual(answer);
      }
      expect(await prisma.regulasi.findMany()).toEqual(rows);
      expect(storedFiles()).toEqual(files);
    });

    it('FR-REG-2 accepts the limits: 300 and 200 characters, 1945, next year and 10 MB', async () => {
      const content = Buffer.alloc(10 * 1024 * 1024, '%PDF-');
      const first = fields({ judul: 'a'.repeat(300), nomor: 'b'.repeat(200), tahun: '1945' });
      const url = '/api/admin/regulasi';
      expect((await postForm(agents.tim_jf, url, first, { file: { content } })).status).toBe(200);
      const second = fields({ tahun: String(tahunMax()) });
      expect((await postForm(agents.tim_jf, url, second, { file: {} })).status).toBe(200);
    });

    it('FR-REG-2 takes "next year" from the calendar in Jakarta', () => {
      expect(tahunMax(new Date('2026-12-31T16:59:59Z'))).toBe(2027);
      expect(tahunMax(new Date('2026-12-31T17:00:00Z'))).toBe(2028);
    });

    it('PRD 9 keeps no new file and loses no old file when saving fails', async () => {
      const regulasi = await create();
      const files = storedFiles();
      const save = jest.spyOn(app.get(FileStorage), 'save');

      jest.spyOn(prisma.regulasi, 'create').mockRejectedValueOnce(new Error('database'));
      const created = await postForm(agents.tim_jf, '/api/admin/regulasi', fields(), { file: {} });
      expect(created.status).toBe(500);

      jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('database'));
      const url = `/api/admin/regulasi/${regulasi.id}`;
      const edited = await postForm(agents.tim_jf, url, fields(), { file: {} }, 'put');
      expect(edited.status).toBe(500);

      // Both files were written before the failure
      expect(save).toHaveBeenCalledTimes(2);
      expect(storedFiles()).toEqual(files);
      expect(await prisma.regulasi.findUnique({ where: { id: regulasi.id } })).toEqual(regulasi);
    });

    it('PRD 9 leaves one file after two replacements at once', async () => {
      const regulasi = await create();
      const others = storedFiles().filter((path) => path !== regulasi.filePath);
      const url = `/api/admin/regulasi/${regulasi.id}`;
      const answers = await Promise.all([
        postForm(agents.tim_jf, url, fields(), { file: {} }, 'put'),
        postForm(agents.super_admin, url, fields(), { file: {} }, 'put'),
      ]);
      expect(answers.map(({ status }) => status)).toEqual([200, 200]);
      const { filePath } = await prisma.regulasi.findUniqueOrThrow({ where: { id: regulasi.id } });
      expect(storedFiles().filter((path) => !others.includes(path))).toEqual([filePath]);
    });

    it.each<Actor>(['pegawai_pusat', 'pegawai_daerah', 'pegawai_tanpa_satker', 'admin_satker'])(
      'FR-REG-2, FR-RBAC-1 answers 403 to %s on every management route',
      async (actor) => {
        const regulasi = await create();
        const files = storedFiles();
        const rows = await prisma.regulasi.findMany();
        const agent = agents[actor];
        const url = `/api/admin/regulasi/${regulasi.id}`;
        const answers = [
          await agent.get('/api/admin/regulasi'),
          await postForm(agent, '/api/admin/regulasi', fields(), { file: {} }),
          await postForm(agent, url, fields(), { file: {} }, 'put'),
          await post(agent, '/api/admin/regulasi', fields()),
          await put(agent, url, fields()),
          await del(agent, url),
        ];
        for (const { status, body } of answers) {
          expect([status, body]).toEqual([
            403,
            { message: 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.' },
          ]);
        }
        expect(await prisma.regulasi.findMany()).toEqual(rows);
        expect(storedFiles()).toEqual(files);
      },
    );

    it('PRD 9 needs the CSRF token for every change', async () => {
      const { id } = await create();
      await csrf(agents.tim_jf);
      await agents.tim_jf.post('/api/admin/regulasi').send(fields()).expect(403);
      await agents.tim_jf.put(`/api/admin/regulasi/${id}`).send(fields()).expect(403);
      await agents.tim_jf.delete(`/api/admin/regulasi/${id}`).expect(403);
      expect(await prisma.regulasi.count({ where: { deletedAt: null } })).toBe(9);
    });

    it('PRD 7 allows 20 uploads per minute, creating and editing together', async () => {
      const { id } = await create();
      for (let i = 0; i < 10; i += 1) {
        expect((await post(agents.tim_jf, '/api/admin/regulasi')).status).toBe(422);
        expect((await put(agents.tim_jf, `/api/admin/regulasi/${id}`)).status).toBe(422);
      }
      const limited = await postForm(agents.tim_jf, '/api/admin/regulasi', fields(), { file: {} });
      expect([limited.status, limited.body]).toEqual([
        429,
        { message: 'Terlalu banyak unggahan. Coba lagi dalam satu menit.' },
      ]);
      expect((await post(agents.super_admin, '/api/admin/regulasi')).status).toBe(422);
    });
  });
});
