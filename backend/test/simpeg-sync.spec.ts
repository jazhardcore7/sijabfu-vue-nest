import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { SimpegPerson } from '../src/simpeg/simpeg-directory';
import { SimpegService } from '../src/simpeg/simpeg.service';
import { createTestApp, createUser, post, signedIn, type TestApp } from './support/app';

const BUDI_NIP = '199505152020121002';

describe('FR-PU-1 SIMPEG sync', () => {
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
    delete process.env.SIMPEG_DRIVER;
  });

  const answer = (findByNip: () => Promise<SimpegPerson | null>) =>
    jest.spyOn(app.get(SimpegService), 'directory').mockReturnValue({ findByNip });
  const sync = async (user: User) => {
    const agent = await signedIn(app, user);
    const response = await post(agent, '/api/pengajuan/sinkron');
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return { agent, response, stored };
  };

  it('FR-PU-1 updates name, jabatan, unit kerja and satker, and prefills Satuan Kerja', async () => {
    const user = await createUser(app, {
      nip: BUDI_NIP,
      ssoId: 'fake-sso-0003',
      name: 'Nama Lama',
      unitKerja: 'Unit Lama',
    });
    const { agent, response, stored } = await sync(user);
    expect([response.status, response.body]).toEqual([
      200,
      {
        ok: true,
        message: 'Data berhasil disinkronkan dengan SIMPEG/SIASN.',
        unitKerja: 'BPS RI Pusat',
      },
    ]);
    expect(stored).toEqual({
      ...user,
      name: 'Budi Pratama, S.Tr.Stat.',
      jabatan: 'Statistisi Ahli Pertama',
      unitKerja: 'BPS RI Pusat',
      satkerKode: '0000',
      updatedAt: stored.updatedAt,
    });

    const page = await agent.get('/api/pengajuan/baru').expect(200);
    expect(page.body).toMatchObject({
      identity: { name: 'Budi Pratama, S.Tr.Stat.' },
      form: { satuanKerja: 'BPS RI Pusat' },
    });
  });

  it('FR-PU-1, FR-SATKER-4 never overwrites with empty values', async () => {
    const user = await createUser(app, { jabatan: 'Tetap', unitKerja: 'Unit', satkerKode: '0000' });
    answer(() => Promise.resolve({ name: 'Nama Simpeg', jabatan: ' ', unitKerja: null }));
    const { response, stored } = await sync(user);
    expect((response.body as { ok: boolean }).ok).toBe(true);
    expect(stored).toEqual({ ...user, name: 'Nama Simpeg', updatedAt: stored.updatedAt });
  });

  it('FR-SATKER-4, FR-SATKER-6 closes Pengajuan when SIMPEG moves the pegawai to a province', async () => {
    const user = await createUser(app, { nip: '200001012024011001' });
    const { agent, stored } = await sync(user);
    expect(stored).toMatchObject({
      satkerTipe: 'provinsi',
      satkerKode: '3200',
      provinsiKode: '32',
      role: 'pegawai',
    });
    await agent.get('/api/pengajuan').expect(403);
  });

  it.each<[string, () => void, string]>([
    ['an unknown NIP', () => {}, 'Data NIP Anda tidak ditemukan di SIMPEG/SIASN.'],
    [
      'a service failure',
      () => answer(() => Promise.reject(new Error('timeout'))),
      'Sinkron SIMPEG/SIASN gagal.',
    ],
    [
      'an unknown driver',
      () => (process.env.SIMPEG_DRIVER = 'siasn'),
      'Driver "siasn" belum dikonfigurasi.',
    ],
  ])('FR-PU-1 gives a warning for %s and the form keeps working', async (_, arrange, reason) => {
    const user = await createUser(app, { unitKerja: 'Unit' });
    arrange();
    const { agent, response, stored } = await sync(user);
    expect([response.status, response.body]).toEqual([
      200,
      {
        ok: false,
        message: `${reason} Data dari akun Anda tetap dapat dipakai.`,
        unitKerja: 'Unit',
      },
    ]);
    expect(stored).toEqual(user);
    await agent.get('/api/pengajuan').expect(200);
  });
});
