import { verify } from 'argon2';
import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  newAgent,
  post,
  signedIn,
  ssoLogin,
  TEST_PASSWORD,
  type Actor,
  type Agent,
  type TestApp,
} from './support/app';

/** Stage 3: Tambah User replaces the SSO sync as the way a user gets into the system. */
describe('Tambah User', () => {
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
    await prisma.user.deleteMany();
    superAdmin = await createUser(app, ACTORS.super_admin);
    agent = await signedIn(app, superAdmin);
  });

  const BARU = {
    nip: '199204122015032009',
    name: 'Laras Sekar Arum, S.Si.',
    email: 'laras.arum@bps.go.id',
    role: 'admin_satker',
    jabatan: 'Pranata SDM Aparatur Ahli Muda',
    unitKerja: 'BPS Provinsi Jawa Tengah',
    satkerTipe: 'provinsi',
    satkerKode: '3300',
    provinsiKode: '33',
  };
  const tambah = (body: object, as = agent) => post(as, '/api/admin/users', { ...BARU, ...body });
  const errors = (response: { body: unknown }) =>
    (response.body as { errors: Record<string, string[]> }).errors;

  it('adds an active account with an unusable password, which signs in through SSO', async () => {
    const response = await tambah({ email: '  laras.arum@bps.go.id ' });
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.any(Number) as number,
      message:
        'User Laras Sekar Arum, S.Si. (Admin Satuan Kerja Provinsi) ditambahkan. Akun ini masuk lewat SSO dengan NIP 199204122015032009.',
    });

    const user = await prisma.user.findUniqueOrThrow({ where: { nip: BARU.nip } });
    expect(user).toMatchObject({
      name: BARU.name,
      email: BARU.email,
      role: 'admin_satker',
      isActive: true,
      jabatan: BARU.jabatan,
      unitKerja: BARU.unitKerja,
      satkerTipe: 'provinsi',
      satkerKode: '3300',
      provinsiKode: '33',
      ssoId: null,
    });
    expect(await verify(user.passwordHash, '')).toBe(false);
    expect(await verify(user.passwordHash, TEST_PASSWORD)).toBe(false);

    const login = await ssoLogin(newAgent(app), BARU.nip);
    expect(login.status).toBe(200);
    expect(login.body).toMatchObject({ user: { nip: BARU.nip, role: 'admin_satker' } });
  });

  it('reads the satker from its code, like resolveSatker', async () => {
    const response = await tambah({
      role: 'pegawai',
      satkerTipe: '',
      satkerKode: '3273',
      provinsiKode: '',
    });
    expect(response.status).toBe(201);
    expect(await prisma.user.findUniqueOrThrow({ where: { nip: BARU.nip } })).toMatchObject({
      satkerTipe: 'kabkota',
      satkerKode: '3273',
      provinsiKode: '32',
    });
  });

  it.each([
    ['pimpinan', { satkerTipe: 'pusat', satkerKode: '0000', provinsiKode: '' }],
    ['tim_jf', { satkerTipe: 'pusat', satkerKode: '', provinsiKode: '' }],
    ['pegawai', { satkerTipe: '', satkerKode: '', provinsiKode: '' }],
  ])('adds a %s without a Daerah satker', async (role, satker) => {
    expect((await tambah({ role, ...satker, jabatan: '', unitKerja: '' })).status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { nip: BARU.nip } });
    expect([user.role, user.jabatan, user.unitKerja, user.provinsiKode]).toEqual([
      role,
      null,
      null,
      null,
    ]);
  });

  it('refuses a NIP or email that is taken, and checks every field', async () => {
    await createUser(app, { nip: BARU.nip });
    await createUser(app, { email: 'dipakai@bps.go.id' });

    const nip = await tambah({});
    expect([nip.status, errors(nip)]).toEqual([422, { nip: ['NIP sudah terdaftar.'] }]);
    const email = await tambah({ nip: '199204122015032010', email: 'dipakai@bps.go.id' });
    expect([email.status, errors(email)]).toEqual([
      422,
      { email: ['Email sudah dipakai user lain.'] },
    ]);

    const invalid = await tambah({ nip: '12345', name: ' ', email: 'bukan-email', role: 'raja' });
    expect(invalid.status).toBe(422);
    expect(errors(invalid)).toEqual({
      nip: ['NIP harus 18 digit angka.'],
      name: ['Nama wajib diisi.'],
      email: ['Email tidak valid.'],
      role: ['Role wajib dipilih.'],
    });
    expect(await prisma.user.count()).toBe(3);
  });

  it.each<[object, string]>([
    [
      { satkerTipe: '', satkerKode: '', provinsiKode: '' },
      'Admin Satuan Kerja Provinsi harus memiliki satuan kerja Provinsi atau Kabupaten/Kota.',
    ],
    [
      { satkerTipe: 'pusat', satkerKode: '0000', provinsiKode: '' },
      'Admin Satuan Kerja Provinsi harus memiliki satuan kerja Provinsi atau Kabupaten/Kota.',
    ],
    [
      { role: 'pegawai', satkerTipe: 'kabkota', satkerKode: '', provinsiKode: '32' },
      'Kode satker wajib diisi untuk satuan kerja Provinsi atau Kabupaten/Kota.',
    ],
    [
      { role: 'pegawai', satkerTipe: 'provinsi', satkerKode: '3300', provinsiKode: '32' },
      'Kode satker 3300 tidak berada di provinsi yang dipilih.',
    ],
    [
      { role: 'pegawai', satkerTipe: 'pusat', satkerKode: '3200', provinsiKode: '' },
      'Kode satker Pusat adalah 0000.',
    ],
  ])('wants a satker for Admin Provinsi and pegawai Daerah: %j', async (body, message) => {
    const response = await tambah(body);
    expect([response.status, errors(response)]).toEqual([422, { satkerTipe: [message] }]);
    expect(await prisma.user.count({ where: { nip: BARU.nip } })).toBe(0);
  });

  it.each<Actor>(['pegawai_pusat', 'admin_satker', 'tim_jf', 'pimpinan'])(
    'is only for Super Admin: 403 for %s',
    async (actor) => {
      const other = await signedIn(app, await createUser(app, ACTORS[actor]));
      expect((await tambah({}, other)).status).toBe(403);
      expect(await prisma.user.count({ where: { nip: BARU.nip } })).toBe(0);
    },
  );
});
