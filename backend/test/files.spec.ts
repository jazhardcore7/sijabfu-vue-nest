import type { StatusKey } from '../src/common/domain';
import type { User, Usulan } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulanWithFiles,
  newAgent,
  signedIn,
  storeFile,
  type Agent,
  type TestApp,
} from './support/app';

const BELUM_DIUNGGAH = { message: 'Dokumen belum diunggah.' };

describe('FR-PS-6 file access', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let owner: User;
  let usulan: Usulan;
  let urls: Record<'berkas' | 'surat' | 'sertifikat', string>;
  let agents: Record<'owner' | 'other' | 'tim_jf' | 'super_admin' | 'admin' | 'otherAdmin', Agent>;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    owner = await createUser(app, ACTORS.pegawai_daerah);
    const admin = await createUser(app, ACTORS.admin_satker);
    const signIn = async (data: Parameters<typeof createUser>[1]) =>
      signedIn(app, await createUser(app, data));
    agents = {
      owner: await signedIn(app, owner),
      admin: await signedIn(app, admin),
      other: await signIn(ACTORS.pegawai_daerah),
      otherAdmin: await signIn(ACTORS.admin_satker),
      tim_jf: await signIn(ACTORS.tim_jf),
      super_admin: await signIn(ACTORS.super_admin),
    };
    usulan = await createUsulanWithFiles(app, owner, 'selesai', {
      submittedById: admin.id,
      suratUsulanPath: storeFile('%PDF-1.4 surat'),
      sertifikatPath: storeFile('%PDF-1.4 sertifikat'),
    });
    const berkas = await prisma.usulanBerkas.findFirstOrThrow({ where: { usulanId: usulan.id } });
    urls = {
      berkas: `/api/files/berkas/${berkas.id}`,
      surat: `/api/files/surat/${usulan.id}`,
      sertifikat: `/api/files/sertifikat/${usulan.id}`,
    };
  });
  afterAll(async () => {
    await app.close();
  });
  afterEach(async () => {
    await setStatus('selesai');
  });

  const setStatus = (statusKey: StatusKey | null) =>
    prisma.usulan.update({ where: { id: usulan.id }, data: { statusKey } });
  const statuses = async (agent: Agent) => ({
    berkas: (await agent.get(urls.berkas)).status,
    surat: (await agent.get(urls.surat)).status,
    sertifikat: (await agent.get(urls.sertifikat)).status,
  });
  const ALL = { berkas: 200, surat: 200, sertifikat: 200 };
  const NONE = { berkas: 403, surat: 403, sertifikat: 403 };

  it('FR-PS-6 sends previews inline and downloads as attachment, with the right names', async () => {
    const berkas = await prisma.usulanBerkas.findFirstOrThrow({ where: { usulanId: usulan.id } });
    const names = {
      berkas: berkas.originalName,
      surat: `surat-usulan-${owner.nip}.pdf`,
      sertifikat: `sertifikat-ukom-${owner.nip}.pdf`,
    };
    for (const type of ['berkas', 'surat', 'sertifikat'] as const) {
      const preview = await agents.owner.get(`${urls[type]}?mode=preview`).expect(200);
      const download = await agents.owner.get(`${urls[type]}?mode=download`).expect(200);
      const byDefault = await agents.owner.get(urls[type]).expect(200);
      const suffix = `filename="${names[type]}"; filename*=UTF-8''${names[type]}`;
      expect(preview.headers['content-disposition']).toBe(`inline; ${suffix}`);
      expect(download.headers['content-disposition']).toBe(`attachment; ${suffix}`);
      expect(byDefault.headers['content-disposition']).toBe(`attachment; ${suffix}`);
      expect(preview.headers).toMatchObject({
        'content-type': 'application/pdf',
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
      });
    }
    const surat = await agents.owner.get(urls.surat);
    expect((surat.body as Buffer).toString()).toBe('%PDF-1.4 surat');
  });

  it('FR-PS-6 keeps special characters of the original name out of the header syntax', async () => {
    const { id, originalName } = await prisma.usulanBerkas.findFirstOrThrow({
      where: { usulanId: usulan.id },
    });
    await prisma.usulanBerkas.update({
      where: { id },
      data: { originalName: 'a"; b\r\nX-Evil: 1 é (1).pdf' },
    });
    const response = await agents.owner.get(urls.berkas).expect(200);
    expect(response.headers['content-disposition']).toBe(
      `attachment; filename="a_; b__X-Evil: 1 _ (1).pdf"; filename*=UTF-8''a%22%3B%20b%0D%0AX-Evil%3A%201%20%C3%A9%20%281%29.pdf`,
    );
    expect(response.headers).not.toHaveProperty('x-evil');
    await prisma.usulanBerkas.update({ where: { id }, data: { originalName } });
  });

  it('FR-PS-6, FR-RBAC-2 refuses other pegawai, other admins and guests', async () => {
    expect(await statuses(agents.other)).toEqual(NONE);
    expect(await statuses(agents.otherAdmin)).toEqual(NONE);
    const response = await agents.other.get(`${urls.berkas}?mode=preview`).expect(403);
    expect(response.body).toEqual({
      message: 'Akses ditolak: Anda tidak dapat membuka dokumen ini.',
    });
    expect(await statuses(newAgent(app))).toEqual({ berkas: 401, surat: 401, sertifikat: 401 });
  });

  it('FR-PS-6 lets staff open every file at every status', async () => {
    for (const status of [null, 'verifikasi', 'selesai'] as const) {
      await setStatus(status);
      expect(await statuses(agents.tim_jf)).toEqual(ALL);
      expect(await statuses(agents.super_admin)).toEqual(ALL);
    }
  });

  it.each<[StatusKey, number, number]>([
    ['verifikasi', 403, 403],
    ['perbaikan', 403, 403],
    ['disetujui', 403, 403],
    ['ditetapkan', 200, 403],
    ['selesai', 200, 200],
  ])(
    'FR-PS-4, FR-PS-5, FR-SATKER-12 at %s: surat %i, sertifikat %i for pegawai and submitter',
    async (status, surat, sertifikat) => {
      await setStatus(status);
      const expected = { berkas: 200, surat, sertifikat };
      expect(await statuses(agents.owner)).toEqual(expected);
      expect(await statuses(agents.admin)).toEqual(expected);
    },
  );

  it('PRD 13.7 hides the files of an unsent Admin Satker draft from the pegawai', async () => {
    await setStatus(null);
    expect(await statuses(agents.owner)).toEqual(NONE);
    expect((await agents.admin.get(urls.berkas)).status).toBe(200);

    const own = await createUsulanWithFiles(app, owner, null);
    const file = await prisma.usulanBerkas.findFirstOrThrow({ where: { usulanId: own.id } });
    await agents.owner.get(`/api/files/berkas/${file.id}`).expect(200);
  });

  it('FR-PS-6 answers 404 when the document, the row or the type does not exist', async () => {
    await prisma.usulan.update({ where: { id: usulan.id }, data: { sertifikatPath: null } });
    const suratUsulanPath = 'usulan/uji/hilang.pdf';
    await prisma.usulan.update({ where: { id: usulan.id }, data: { suratUsulanPath } });
    for (const url of [
      urls.sertifikat,
      urls.surat,
      '/api/files/berkas/99999',
      '/api/files/surat/99999',
      `/api/files/lainnya/${usulan.id}`,
      '/api/files/berkas/abc',
      '/api/files/berkas/99999999999999999999',
    ]) {
      const response = await agents.owner.get(url);
      expect([url, response.status, response.body]).toEqual([url, 404, BELUM_DIUNGGAH]);
    }
  });
});
