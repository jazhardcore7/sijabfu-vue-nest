import type { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import type { UserList } from '../src/users/users.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  patch,
  signedIn,
  type Actor,
  type Agent,
  type TestApp,
} from './support/app';

describe('Daftar User', () => {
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
    superAdmin = await createUser(app, { ...ACTORS.super_admin, name: 'Super Satu' });
    agent = await signedIn(app, superAdmin);
  });

  const list = async (query = '') =>
    (await agent.get(`/api/admin/users${query}`).expect(200)).body as UserList;
  const names = async (query: string) => (await list(query)).data.map(({ name }) => name);
  const save = (target: User, body: object, as = agent) =>
    patch(as, `/api/admin/users/${target.id}`, { role: target.role, isActive: true, ...body });
  const stored = ({ id }: User) => prisma.user.findUniqueOrThrow({ where: { id } });
  const refused = async (target: User, body: object, message: string) => {
    const before = await stored(target);
    const response = await save(target, body);
    expect([response.status, (response.body as { message: string }).message]).toEqual([
      422,
      message,
    ]);
    expect(await stored(target)).toEqual(before);
  };

  describe('FR-USR-1 list', () => {
    it('FR-USR-1 searches name, NIP and email, by name, 15 per page', async () => {
      await createUser(app, { name: 'Andi Cari', nip: '111222333444555666' });
      await createUser(app, { ...ACTORS.tim_jf, name: 'Andi Tim', email: 'khusus@example.test' });
      for (let i = 10; i < 30; i++) await createUser(app, { name: `Pengisi ${i}` });

      expect(await names('?q=andi')).toEqual(['Andi Cari', 'Andi Tim']);
      expect(await names('?q=111222333')).toEqual(['Andi Cari']);
      expect(await names('?q=khusus%40')).toEqual(['Andi Tim']);
      expect(await names('?q=Andi&role=tim_jf')).toEqual(['Andi Tim']);

      const first = await list('?role=tidak-ada');
      expect(first.meta).toEqual({ page: 1, perPage: 15, total: 23 });
      expect(first.data).toHaveLength(15);
      expect((await list('?page=9')).data.at(-1)?.name).toBe('Super Satu');
      expect(JSON.stringify(first)).not.toContain('passwordHash');
    });

    it('FR-USR-1, FR-SATKER-3 filters by satker, "Satker belum diisi" and province', async () => {
      await createUser(app, { ...ACTORS.pegawai_tanpa_satker, name: 'Tanpa Satker' });
      await createUser(app, { ...ACTORS.pegawai_daerah, name: 'Jabar' });
      await createUser(app, {
        ...ACTORS.pegawai_daerah,
        satkerKode: '3300',
        provinsiKode: '33',
        name: 'Jateng',
      });
      expect(await names('?satker=kosong')).toEqual(['Tanpa Satker']);
      expect(await names('?satker=provinsi&provinsi=32')).toEqual(['Jabar']);

      const { data, filters, satkerMissing } = await list('?provinsi=32');
      expect(satkerMissing).toBe(1);
      expect(data[0]).toMatchObject({
        roleLabel: 'Pegawai',
        satkerLabel: 'Provinsi',
        satkerKode: '3200',
        provinsi: 'Jawa Barat',
        isActive: true,
      });
      expect(filters.role).toContainEqual({
        value: 'admin_satker',
        label: 'Admin Satuan Kerja Provinsi',
      });
      expect(filters.satker.at(-1)).toEqual({ value: 'kosong', label: 'Satker belum diisi' });
    });
  });

  describe('FR-USR-1 change', () => {
    it('FR-USR-1 changes role and active flag; a deactivated user is signed out', async () => {
      const pegawai = await createUser(app, { name: 'Andi' });
      const theirs = await signedIn(app, pegawai);

      const response = await save(pegawai, { role: 'tim_jf' });
      expect([response.status, response.body]).toEqual([
        200,
        { message: 'Data Andi diperbarui: Tim Pembinaan JF, aktif, satker Pusat.' },
      ]);
      await theirs.get('/api/verifikasi').expect(200);

      expect((await save(pegawai, { isActive: false })).status).toBe(200);
      expect(await stored(pegawai)).toMatchObject({ role: 'pegawai', isActive: false });
      await theirs.get('/api/auth/me').expect(401);
    });

    it('FR-USR-1 a Super Admin cannot demote or deactivate themselves', async () => {
      await createUser(app, ACTORS.super_admin);
      const message = 'Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri.';
      await refused(superAdmin, { role: 'tim_jf' }, message);
      await refused(superAdmin, { isActive: false }, message);
      expect((await save(superAdmin, { satkerKode: '0001' })).status).toBe(200);
    });

    it('FR-USR-1 protects the last active Super Admin', async () => {
      const other = await createUser(app, ACTORS.super_admin);
      const inactive = await createUser(app, { ...ACTORS.super_admin, isActive: false });
      expect((await save(inactive, { role: 'pegawai', isActive: false })).status).toBe(200);

      // Both demote each other at the same time: one must lose
      const theirs = await signedIn(app, other);
      const [a, b] = await Promise.all([
        save(other, { role: 'tim_jf' }),
        save(superAdmin, { role: 'tim_jf' }, theirs),
      ]);
      expect([a.status, b.status].filter((status) => status === 200)).toHaveLength(1);
      expect(await prisma.user.count({ where: { role: 'super_admin', isActive: true } })).toBe(1);
    });

    it('FR-USR-1 refuses unknown values and ignores other fields', async () => {
      const user = await createUser(app);
      await refused(user, { role: 'admin' }, 'Role tidak dikenal.');
      await refused(user, { isActive: 'ya' }, 'Status akun tidak valid.');
      expect((await save(user, { nip: '1', name: 'X', passwordHash: 'x' })).status).toBe(200);
      const { nip, name, passwordHash } = await stored(user);
      expect([nip, name, passwordHash]).toEqual([user.nip, user.name, user.passwordHash]);
      const missing = await patch(agent, '/api/admin/users/99999', {
        role: 'pegawai',
        isActive: true,
      });
      expect(missing.status).toBe(404);
    });

    it.each<Actor>(['pegawai_pusat', 'admin_satker', 'tim_jf'])(
      'FR-USR-1 is closed to %s',
      async (actor) => {
        const user = await createUser(app, ACTORS[actor]);
        const theirs = await signedIn(app, user);
        await theirs.get('/api/admin/users').expect(403);
        expect((await save(user, { role: 'super_admin' }, theirs)).status).toBe(403);
        expect((await stored(user)).role).toBe(ACTORS[actor].role);
      },
    );
  });

  describe('FR-SATKER-3', () => {
    it('FR-SATKER-3 makes an Admin Satker with province, and refuses one without', async () => {
      const user = await createUser(app);
      const wajib = 'Admin Satuan Kerja Provinsi wajib memiliki provinsi.';
      const daerah =
        'Admin Satuan Kerja Provinsi harus memiliki satuan kerja Provinsi atau Kabupaten/Kota.';
      const role = 'admin_satker';
      await refused(user, { role }, daerah);
      await refused(user, { role, satkerTipe: 'pusat', provinsiKode: '32' }, daerah);
      await refused(user, { role, satkerTipe: 'provinsi', satkerKode: '' }, wajib);

      const satker = { satkerTipe: 'provinsi', satkerKode: '3200', provinsiKode: '32' };
      expect((await save(user, { role, ...satker })).status).toBe(200);
      expect(await stored(user)).toMatchObject({ role, ...satker });
    });

    it('FR-SATKER-3 wants a province for Daerah, and Pusat clears it', async () => {
      const user = await createUser(app);
      await refused(
        user,
        { satkerTipe: 'kabkota', provinsiKode: '' },
        'Satuan kerja Provinsi atau Kabupaten/Kota wajib memiliki provinsi.',
      );
      const kabkota = { satkerTipe: 'kabkota', satkerKode: '3273', provinsiKode: '32' };
      expect((await save(user, kabkota)).status).toBe(200);
      expect(await stored(user)).toMatchObject(kabkota);
      // Missing fields keep the stored values
      expect((await save(user, { isActive: false })).status).toBe(200);
      expect(await stored(user)).toMatchObject({ ...kabkota, isActive: false });

      const pusat = { satkerTipe: 'pusat', satkerKode: '0000', provinsiKode: '32' };
      expect((await save(user, pusat)).status).toBe(200);
      expect(await stored(user)).toMatchObject({ ...pusat, provinsiKode: null });
      expect((await save(user, { satkerTipe: '', satkerKode: null })).status).toBe(200);
      expect(await stored(user)).toMatchObject({ satkerTipe: null, satkerKode: null });
    });

    it('FR-SATKER-3 checks the code and the province', async () => {
      const user = await createUser(app);
      const kabkota = { satkerTipe: 'kabkota', provinsiKode: '32' };
      await refused(
        user,
        { ...kabkota, satkerKode: '3373' },
        'Kode satker 3373 tidak berada di provinsi yang dipilih.',
      );
      await refused(user, { ...kabkota, satkerKode: '32A3' }, 'Kode satker harus 4 digit angka.');
      await refused(user, { ...kabkota, provinsiKode: '99' }, 'Provinsi tidak dikenal.');
      await refused(user, { satkerTipe: 'desa' }, 'Tipe satuan kerja tidak dikenal.');
    });
  });
});
