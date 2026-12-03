import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import { FakeSsoProvider } from '../src/sso/fake-sso.provider';
import type { SsoPerson } from '../src/sso/sso-provider';
import { SsoService } from '../src/sso/sso.service';
import type { SsoSyncHistory } from '../src/users/sso-sync.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  post,
  signedIn,
  type Agent,
  type TestApp,
} from './support/app';

const SUPER_ADMIN = FAKE_DIRECTORY[1];
const BUDI = FAKE_DIRECTORY[2];
const SITI = FAKE_DIRECTORY[3];
const ADMIN = FAKE_DIRECTORY[6];
const TANPA_SATKER = FAKE_DIRECTORY[8];

describe('Sinkronisasi Data SSO', () => {
  let app: TestApp;
  let prisma: PrismaService;
  let superAdmin: User;
  let agent: Agent;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await prisma.ssoSyncLog.deleteMany();
    await prisma.user.deleteMany();
    // Not one of the directory: its fixed NIP would reach the login limit
    superAdmin = await createUser(app, ACTORS.super_admin);
    agent = await signedIn(app, superAdmin);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    delete process.env.SSO_DRIVER;
  });

  const run = async () => {
    const response = await post(agent, '/api/admin/sso-sync');
    expect(response.status).toBe(200);
    return response.body as { ok: boolean; message: string };
  };
  const lastLog = () => prisma.ssoSyncLog.findFirstOrThrow({ orderBy: { id: 'desc' } });
  const byNip = (nip: string) => prisma.user.findUniqueOrThrow({ where: { nip } });
  const directory = (people: () => Promise<readonly SsoPerson[]>) => {
    const provider = new FakeSsoProvider();
    provider.directory = people;
    jest.spyOn(app.get(SsoService), 'provider').mockReturnValue(provider);
  };

  it('FR-USR-2, FR-USR-3 adds and updates users, never their role, and writes a log', async () => {
    const budi = await createUser(app, {
      ...ACTORS.tim_jf,
      nip: BUDI.nip,
      name: 'Nama Lama',
      email: 'lama@bps.go.id',
    });
    const { passwordHash } = budi;
    const { nip, email } = SUPER_ADMIN;
    await createUser(app, { ...ACTORS.super_admin, nip, email });

    expect(await run()).toEqual({
      ok: true,
      message:
        'Sinkronisasi selesai: 8 user baru, 2 diperbarui, 0 gagal, 2 user tanpa data satker.',
    });
    const log = await lastLog();
    expect(log).toMatchObject({
      triggeredById: superAdmin.id,
      createdCount: 8,
      updatedCount: 2,
      failedCount: 0,
      satkerMissingCount: 2,
      error: null,
    });
    expect(log.finishedAt).not.toBeNull();

    expect(await byNip(BUDI.nip)).toMatchObject({
      name: BUDI.name,
      email: BUDI.email,
      role: 'tim_jf',
      ssoId: BUDI.ssoId,
      passwordHash,
    });
    expect((await byNip(SUPER_ADMIN.nip)).role).toBe('super_admin');

    const added = await byNip(FAKE_DIRECTORY[5].nip);
    expect(added).toMatchObject({
      role: 'pegawai',
      isActive: true,
      satkerTipe: 'kabkota',
      satkerKode: '3273',
      provinsiKode: '32',
    });
    expect(added.passwordHash).toMatch(/^\$argon2/);
  });

  it('FR-USR-2 a second run changes nothing but writes its own log', async () => {
    await run();
    expect((await run()).message).toContain('0 user baru, 0 diperbarui, 0 gagal');
    expect(await prisma.ssoSyncLog.count()).toBe(2);
  });

  it('FR-SATKER-4 fills satker, keeps roles and never clears stored values', async () => {
    await createUser(app, { ...ACTORS.admin_satker, nip: ADMIN.nip, email: ADMIN.email });
    await createUser(app, { nip: SITI.nip, email: SITI.email, satkerTipe: 'pusat' });
    await createUser(app, {
      ...ACTORS.pegawai_daerah,
      nip: TANPA_SATKER.nip,
      email: TANPA_SATKER.email,
      unitKerja: 'Unit Tersimpan',
    });
    await run();

    expect(await byNip(ADMIN.nip)).toMatchObject({ role: 'admin_satker', provinsiKode: '32' });
    expect((await byNip(SITI.nip)).satkerTipe).toBe('pusat');
    expect(await byNip(TANPA_SATKER.nip)).toMatchObject({
      satkerKode: '3200',
      unitKerja: 'Unit Tersimpan',
    });
    expect((await lastLog()).satkerMissingCount).toBe(0);
  });

  it('FR-USR-2 counts unusable rows as failed and goes on', async () => {
    await createUser(app, { nip: '301', email: 'dipakai@example.test' });
    directory(() =>
      Promise.resolve([
        { nip: ' ', name: 'Tanpa NIP', email: 'tanpa@example.test' },
        { nip: '302', name: 'Email Salah', email: 'bukan-email' },
        { nip: '303', name: 'Email Bentrok', email: 'dipakai@example.test' },
        { nip: '304', name: 'Valid', email: 'valid@example.test' },
      ]),
    );
    expect((await run()).ok).toBe(true);
    const log = await lastLog();
    expect([log.createdCount, log.updatedCount, log.failedCount]).toEqual([1, 0, 3]);
    expect(log.error).toBe(
      'Data NIP (kosong) tidak valid: NIP wajib diisi. | Data NIP 302 tidak valid: Email tidak valid. | Email dipakai@example.test untuk NIP 303 sudah dipakai user lain.',
    );
    expect(await prisma.user.count({ where: { nip: '303' } })).toBe(0);
  });

  it('FR-USR-2 limits the stored error to 2000 characters', async () => {
    directory(() =>
      Promise.resolve(
        Array.from({ length: 60 }, (_, i) => ({ nip: String(i), name: '', email: '' })),
      ),
    );
    await run();
    const { error, failedCount } = await lastLog();
    expect([error?.length, failedCount]).toEqual([2000, 60]);
  });

  it('FR-USR-2 logs a directory that cannot be read', async () => {
    directory(() => Promise.reject(new Error('koneksi ditolak')));
    expect(await run()).toEqual({
      ok: false,
      message: 'Sinkronisasi gagal: Direktori SSO tidak dapat dibaca: koneksi ditolak',
    });
    expect((await lastLog()).finishedAt).not.toBeNull();
    jest.restoreAllMocks();

    process.env.SSO_DRIVER = 'keycloak';
    expect((await run()).message).toContain('Driver "keycloak" belum dikonfigurasi.');
  });

  it('FR-USR-2 pages the history by 15, newest first', async () => {
    for (let i = 1; i <= 16; i++) {
      await prisma.ssoSyncLog.create({
        data: { triggeredById: superAdmin.id, startedAt: new Date(), createdCount: i },
      });
    }
    const get = async (query: string) =>
      (await agent.get(`/api/admin/sso-sync${query}`).expect(200)).body as SsoSyncHistory;
    const first = await get('');
    expect(first.meta).toEqual({ page: 1, perPage: 15, total: 16 });
    expect(first.driver).toBe('fake');
    expect(first.data[0]).toMatchObject({ createdCount: 16, triggeredBy: superAdmin.name });
    expect((await get('?page=2')).data.map(({ createdCount }) => createdCount)).toEqual([1]);
  });

  it('FR-USR-2 is only for Super Admin', async () => {
    for (const actor of ['pegawai_pusat', 'admin_satker', 'tim_jf'] as const) {
      const other = await signedIn(app, await createUser(app, ACTORS[actor]));
      await other.get('/api/admin/sso-sync').expect(403);
      expect((await post(other, '/api/admin/sso-sync')).status).toBe(403);
    }
    expect(await prisma.ssoSyncLog.count()).toBe(0);
  });
});
