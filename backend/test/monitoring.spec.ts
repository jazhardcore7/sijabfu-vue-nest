import type { StatusKey } from '../src/common/domain';
import type { User, Usulan } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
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

interface MonitoringView {
  data: {
    namaLengkap: string;
    diajukanOleh: string;
    progress: number;
    stages: { label: string; state: string }[];
    rollbackTo: { value: string; label: string }[];
  }[];
  counts: Record<string, number>;
}

describe('Monitoring Progress UKOM (PRD 5.6)', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let superUser: User;
  let staff: Agent;
  let superAdmin: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.usulan.deleteMany();
    // New users, because uploads are limited per user
    staff = await signedIn(app, await createUser(app, ACTORS.tim_jf));
    superUser = await createUser(app, ACTORS.super_admin);
    superAdmin = await signedIn(app, superUser);
  });

  const usulanAt = async (
    status: StatusKey | null,
    data: Parameters<typeof createUsulan>[3] = {},
    user: Parameters<typeof createUser>[1] = {},
  ) => createUsulan(app, await createUser(app, user), status, data);
  const view = async (query = '', as = staff) =>
    (await as.get(`/api/monitoring${query}`).expect(200)).body as MonitoringView;
  const usulanNow = ({ id }: Usulan) => prisma.usulan.findUniqueOrThrow({ where: { id } });
  const logs = ({ id }: Usulan) => prisma.usulanStatusLog.findMany({ where: { usulanId: id } });
  const upload = (
    usulan: Usulan,
    action: 'tetapkan' | 'selesaikan',
    files: Record<string, TestFile>,
    fields: Record<string, string> = {},
    as = staff,
  ) => postForm(as, `/api/monitoring/${usulan.id}/${action}`, fields, files);
  const rollback = (usulan: Usulan, body: object, as = superAdmin) =>
    post(as, `/api/monitoring/${usulan.id}/rollback`, body);

  describe('list', () => {
    it('FR-MON-1 counts equal the database, whatever the status or search, without drafts', async () => {
      const expected = { verifikasi: 3, perbaikan: 1, disetujui: 2, ditetapkan: 1, selesai: 4 };
      for (const [status, n] of Object.entries(expected)) {
        for (let i = 0; i < n; i++) await usulanAt(status as StatusKey);
      }
      await usulanAt(null);

      for (const query of ['', '?status=selesai', '?q=tidak-ada']) {
        expect((await view(query)).counts).toEqual({ ...expected, total: 11 });
      }
      expect((await view('?status=selesai')).data).toHaveLength(4);
      expect((await view('?q=tidak-ada')).data).toEqual([]);
    });

    it('FR-MON-1 searches by name and has 15 per page', async () => {
      await usulanAt('verifikasi', {}, { name: 'Siti Cari' });
      for (let i = 0; i < 16; i++) await usulanAt('verifikasi');
      expect((await view()).data).toHaveLength(15);
      expect((await view('?page=2')).data).toHaveLength(2);
      expect((await view('?q=siti')).data.map((item) => item.namaLengkap)).toEqual(['Siti Cari']);
    });

    it('FR-SATKER-18 counts and list follow the satker and province filters', async () => {
      const admin = await createUser(app, { ...ACTORS.admin_satker, name: 'Admin Jateng' });
      const kota = { satkerTipe: 'kabkota', provinsiKode: '33' };
      await usulanAt('perbaikan', { submittedById: admin.id }, kota);
      await usulanAt('verifikasi', {}, ACTORS.pegawai_daerah);
      await usulanAt('verifikasi');

      const filtered = await view('?satker=kabkota');
      expect(filtered.data.map((item) => item.diajukanOleh)).toEqual([
        'Admin Jateng (Admin Satuan Kerja Provinsi)',
      ]);
      expect(filtered.counts).toMatchObject({ total: 1, perbaikan: 1, verifikasi: 0 });
      expect((await view('?provinsi=32')).counts).toMatchObject({ total: 1, verifikasi: 1 });
      expect((await view()).counts.total).toBe(3);
    });

    it.each<[StatusKey, number, string[]]>([
      ['verifikasi', 0, ['active', 'pending', 'pending', 'pending']],
      ['perbaikan', 0, ['perbaikan', 'pending', 'pending', 'pending']],
      ['disetujui', 25, ['done', 'active', 'pending', 'pending']],
      ['ditetapkan', 50, ['done', 'done', 'active', 'pending']],
      ['selesai', 100, ['done', 'done', 'done', 'done']],
    ])('FR-MON-1 shows the progress at %s', async (status, progress, states) => {
      await usulanAt(status);
      const [item] = (await view()).data;
      expect(item.progress).toBe(progress);
      expect(item.stages.map((stage) => stage.state)).toEqual(states);
      expect(item.stages.map((stage) => stage.label)).toEqual([
        'Verifikasi',
        'Disetujui',
        'Ditetapkan',
        'Selesai',
      ]);
    });

    it('FR-MON-5 offers the earlier statuses to Super Admin only', async () => {
      await usulanAt('ditetapkan');
      expect((await view('', superAdmin)).data[0].rollbackTo).toEqual([
        { value: 'verifikasi', label: 'Verifikasi' },
        { value: 'perbaikan', label: 'Perbaikan' },
        { value: 'disetujui', label: 'Disetujui (MS)' },
      ]);
      expect((await view()).data[0].rollbackTo).toEqual([]);

      await prisma.usulan.updateMany({ data: { statusKey: 'perbaikan' } });
      expect((await view('', superAdmin)).data[0].rollbackTo).toEqual([]);
    });
  });

  describe('surat and sertifikat', () => {
    it('FR-MON-3, FR-MON-4 "Tetapkan" stores the surat and logs the change', async () => {
      const usulan = await usulanAt('disetujui', {}, { name: 'Andi' });
      const response = await upload(usulan, 'tetapkan', { surat: {} }, { catatan: 'Untuk Andi' });
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Andi: Surat usulan diterbitkan. Status: Ditetapkan.' },
      ]);
      const saved = await usulanNow(usulan);
      expect(saved.statusKey).toBe('ditetapkan');
      expect(saved.suratUsulanPath).toMatch(/^usulan\/[0-9a-f-]{36}\.pdf$/);
      expect(storedFiles()).toContain(saved.suratUsulanPath);
      // The note goes to the log only
      expect(saved.catatan).toBeNull();
      const [log] = await logs(usulan);
      expect(log).toMatchObject({
        fromStatus: 'disetujui',
        toStatus: 'ditetapkan',
        catatan: 'Untuk Andi',
      });
    });

    it('FR-MON-3, FR-MON-4 "Selesaikan" stores the sertifikat and hasil UKOM', async () => {
      const usulan = await usulanAt('ditetapkan', {}, { name: 'Andi' });
      const fields = { hasilUkom: ' Kompeten ', catatan: '' };
      const response = await upload(usulan, 'selesaikan', { sertifikat: {} }, fields, superAdmin);
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Andi: Sertifikat UKOM diunggah. Status: Selesai.' },
      ]);
      const saved = await usulanNow(usulan);
      expect(saved).toMatchObject({ statusKey: 'selesai', hasilUkom: 'Kompeten' });
      expect(storedFiles()).toContain(saved.sertifikatPath);
      expect(await logs(usulan)).toHaveLength(1);
    });

    describe.each([
      ['disetujui', 'tetapkan', 'surat', 'surat usulan', 'suratUsulanPath'],
      ['ditetapkan', 'selesaikan', 'sertifikat', 'sertifikat UKOM', 'sertifikatPath'],
    ] as const)('at %s, %s', (from, action, field, document, column) => {
      const Document = document.replace('s', 'S');
      let usulan: Usulan;
      let filesBefore: string[];

      beforeEach(async () => {
        usulan = await usulanAt(from);
        filesBefore = storedFiles();
      });
      const expectUnchanged = async () => {
        expect(await usulanNow(usulan)).toEqual(usulan);
        expect(await logs(usulan)).toEqual([]);
        expect(storedFiles()).toEqual(filesBefore);
      };

      it('FR-MON-4 needs the file', async () => {
        const response = await upload(usulan, action, {});
        expect(response.status).toBe(422);
        expect((response.body as { message: string }).message).toContain(
          `${Document} wajib diunggah.`,
        );
        // Under another field name it does not count
        expect((await upload(usulan, action, { lain: {} })).status).toBe(422);
        await expectUnchanged();
      });

      it.each<[string, TestFile]>([
        ['extension', { name: 'surat.docx' }],
        ['MIME type', { type: 'application/msword' }],
        ['header', { content: 'bukan PDF' }],
      ])('FR-MON-4 refuses a file that is no PDF by its %s', async (_, file) => {
        const response = await upload(usulan, action, { [field]: file });
        const message = `${Document} harus berformat PDF.`;
        expect([response.status, response.body]).toEqual([
          422,
          { message, errors: { [field]: [message] } },
        ]);
        await expectUnchanged();
      });

      it('FR-MON-4 allows 5 MB and not more', async () => {
        const content = Buffer.alloc(5 * 1024 * 1024 + 1, '%PDF-');
        const response = await upload(usulan, action, { [field]: { content } });
        const message = `Ukuran ${document} maksimal 5 MB.`;
        expect([response.status, response.body]).toEqual([
          422,
          { message, errors: { [field]: [message] } },
        ]);
        await expectUnchanged();
        const largest = { content: content.subarray(0, -1) };
        expect((await upload(usulan, action, { [field]: largest })).status).toBe(200);
      });

      it('FR-MON-4 limits the texts to 1000 characters', async () => {
        for (const text of field === 'surat' ? ['catatan'] : ['catatan', 'hasilUkom']) {
          const fields = { [text]: 'x'.repeat(1001) };
          const response = await upload(usulan, action, { [field]: {} }, fields);
          expect(response.status).toBe(422);
          expect(response.body).toHaveProperty(['errors', text]);
        }
        await expectUnchanged();
      });

      it('FR-MON-4 removes the stored file when the transition fails', async () => {
        // Fails after the file was stored: the log cannot be written
        await prisma.$executeRawUnsafe(
          `CREATE TRIGGER gagal BEFORE INSERT ON UsulanStatusLog BEGIN SELECT RAISE(ABORT, 'uji'); END`,
        );
        try {
          expect((await upload(usulan, action, { [field]: {} })).status).toBe(500);
        } finally {
          await prisma.$executeRawUnsafe('DROP TRIGGER gagal');
        }
        await expectUnchanged();
      });

      it('FR-MON-4 one of two simultaneous uploads wins and only its file stays', async () => {
        const responses = await Promise.all([
          upload(usulan, action, { [field]: {} }),
          upload(usulan, action, { [field]: {} }, {}, superAdmin),
        ]);
        expect(responses.map((response) => response.status).sort()).toEqual([200, 422]);
        const path = (await usulanNow(usulan))[column];
        expect(storedFiles()).toEqual([...filesBefore, path].sort());
        expect(await logs(usulan)).toHaveLength(1);
      });

      it('FR-MON-4 replaces the document left by a rollback, once the change is saved', async () => {
        const old = storeFile();
        await prisma.usulan.update({ where: { id: usulan.id }, data: { [column]: old } });
        // A refused upload keeps it
        expect((await upload(usulan, action, {})).status).toBe(422);
        expect(storedFiles()).toContain(old);

        expect((await upload(usulan, action, { [field]: {} })).status).toBe(200);
        expect(storedFiles()).not.toContain(old);
        expect(storedFiles()).toContain((await usulanNow(usulan))[column]);
      });
    });

    it.each<[StatusKey, 'tetapkan' | 'selesaikan']>([
      ['verifikasi', 'tetapkan'],
      ['perbaikan', 'tetapkan'],
      ['ditetapkan', 'tetapkan'],
      ['selesai', 'tetapkan'],
      ['verifikasi', 'selesaikan'],
      ['perbaikan', 'selesaikan'],
      ['disetujui', 'selesaikan'],
      ['selesai', 'selesaikan'],
    ])(
      'FR-MON-2, FR-MON-4 at %s "%s" changes nothing and stores no file',
      async (status, action) => {
        const usulan = await usulanAt(status, {
          suratUsulanPath: storeFile(),
          sertifikatPath: storeFile(),
        });
        const filesBefore = storedFiles();
        const field = action === 'tetapkan' ? 'surat' : 'sertifikat';
        const to = action === 'tetapkan' ? 'ditetapkan' : 'selesai';

        const response = await upload(usulan, action, { [field]: {} });
        expect([response.status, response.body]).toEqual([
          422,
          { message: `Perubahan status dari "${status}" ke "${to}" tidak diizinkan.` },
        ]);
        expect(await usulanNow(usulan)).toEqual(usulan);
        expect(await logs(usulan)).toEqual([]);
        expect(storedFiles()).toEqual(filesBefore);
      },
    );

    it('PRD 7 allows 20 uploads per minute per user', async () => {
      const usulan = await usulanAt('verifikasi');
      const statuses: number[] = [];
      for (let i = 0; i < 21; i++) {
        statuses.push((await upload(usulan, i % 2 ? 'tetapkan' : 'selesaikan', {})).status);
      }
      expect(statuses).toEqual([...Array<number>(20).fill(422), 429]);
      expect((await upload(usulan, 'tetapkan', {}, {}, superAdmin)).status).toBe(422);
    });
  });

  describe('rollback', () => {
    it('FR-MON-5 by Super Admin with a reason is logged and keeps the documents', async () => {
      const surat = storeFile();
      const usulan = await usulanAt('ditetapkan', { suratUsulanPath: surat }, { name: 'Andi' });
      const response = await rollback(usulan, { keStatus: 'disetujui', alasan: 'Nomor salah' });
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Andi: Status dikembalikan ke Disetujui (MS).' },
      ]);
      expect(await usulanNow(usulan)).toMatchObject({
        statusKey: 'disetujui',
        suratUsulanPath: surat,
      });
      expect(storedFiles()).toContain(surat);
      const saved = await logs(usulan);
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({
        fromStatus: 'ditetapkan',
        toStatus: 'disetujui',
        catatan: 'Nomor salah',
        actorId: superUser.id,
      });
    });

    it.each([
      [{ keStatus: 'ditetapkan' }, 'Alasan rollback wajib diisi.'],
      [{ keStatus: 'ditetapkan', alasan: '  ' }, 'Alasan rollback wajib diisi.'],
      [{ keStatus: 'ditetapkan', alasan: 'x'.repeat(1001) }, 'maksimal 1000 karakter.'],
      [{ keStatus: 'selesai', alasan: 'x' }, 'Rollback hanya boleh ke status sebelumnya.'],
      [{ keStatus: 'lain', alasan: 'x' }, 'Rollback hanya boleh ke status sebelumnya.'],
      [{ alasan: 'x' }, 'Rollback hanya boleh ke status sebelumnya.'],
      [{ keStatus: 5, alasan: 'x' }, 'Status tujuan tidak valid.'],
    ])('FR-MON-5 refuses an invalid request (%#)', async (body, message) => {
      const usulan = await usulanAt('selesai');
      const response = await rollback(usulan, body);
      expect(response.status).toBe(422);
      expect((response.body as { message: string }).message).toContain(message);
      expect(await usulanNow(usulan)).toEqual(usulan);
      expect(await logs(usulan)).toEqual([]);
    });

    it('FR-MON-5 from selesai is allowed although a newer proposal is active', async () => {
      // A pegawai may have many proposals at once (FR-PU-6); PRD 13.8 no longer applies
      const pegawai = await createUser(app);
      const usulan = await createUsulan(app, pegawai, 'selesai');
      await createUsulan(app, pegawai, null);
      const response = await rollback(usulan, { keStatus: 'ditetapkan', alasan: 'x' });
      expect(response.status).toBe(200);
      expect((await usulanNow(usulan)).statusKey).toBe('ditetapkan');
    });

    it('FR-MON-5 gives Tim JF 403', async () => {
      const usulan = await usulanAt('ditetapkan');
      const response = await rollback(usulan, { keStatus: 'disetujui', alasan: 'x' }, staff);
      expect([response.status, response.body]).toEqual([
        403,
        { message: 'Hanya Super Admin yang dapat melakukan rollback status.' },
      ]);
      expect(await usulanNow(usulan)).toEqual(usulan);
      expect(await logs(usulan)).toEqual([]);
    });
  });

  it('FR-MON-2 gives 404 for a draft or unknown proposal and stores no file', async () => {
    const draft = await usulanAt(null);
    const filesBefore = storedFiles();
    for (const id of [draft.id, 999_999]) {
      const usulan = { ...draft, id };
      expect((await upload(usulan, 'tetapkan', { surat: {} })).status).toBe(404);
      expect((await upload(usulan, 'selesaikan', { sertifikat: {} })).status).toBe(404);
      expect((await rollback(usulan, { keStatus: 'verifikasi', alasan: 'x' })).status).toBe(404);
    }
    expect(storedFiles()).toEqual(filesBefore);
    expect(await usulanNow(draft)).toEqual(draft);
  });

  it('FR-RBAC-1 refuses everyone outside the staff', async () => {
    const pegawai = await createUser(app);
    const usulan = await createUsulan(app, pegawai, 'disetujui');
    const filesBefore = storedFiles();
    const outsiders: [Agent, number][] = [
      [newAgent(app), 401],
      [await signedIn(app, pegawai), 403],
      [await signedIn(app, await createUser(app, ACTORS.admin_satker)), 403],
    ];
    for (const [agent, status] of outsiders) {
      const responses = [
        await upload(usulan, 'tetapkan', { surat: {} }, {}, agent),
        await upload(usulan, 'selesaikan', { sertifikat: {} }, {}, agent),
        await rollback(usulan, { keStatus: 'verifikasi', alasan: 'x' }, agent),
      ];
      expect(responses.map((response) => response.status)).toEqual([status, status, status]);
    }
    expect(await usulanNow(usulan)).toEqual(usulan);
    expect(storedFiles()).toEqual(filesBefore);
  });
});
