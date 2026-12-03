import { PrismaService } from '../src/prisma/prisma.service';
import {
  ACTORS,
  createTestApp,
  createUser,
  newAgent,
  signedIn,
  type Actor,
  type TestApp,
} from './support/app';

describe('FR-TK-1 Tim Kerja', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await app.get(PrismaService).user.updateMany({ data: { isActive: false } });
  });

  it('FR-TK-1 lists the active Tim JF users by name, for every role', async () => {
    const second = await createUser(app, { ...ACTORS.tim_jf, name: 'Rina Pembina' });
    const first = await createUser(app, {
      ...ACTORS.tim_jf,
      name: 'Anggota Satu',
      jabatan: 'Ketua Tim',
      bidang: 'Biro SDM',
    });
    await createUser(app, { ...ACTORS.tim_jf, name: 'Anggota Nonaktif', isActive: false });

    for (const actor of Object.keys(ACTORS) as Actor[]) {
      if (actor === 'tim_jf') continue;
      const agent = await signedIn(app, await createUser(app, ACTORS[actor]));
      const response = await agent.get('/api/tim-kerja').expect(200);
      // Nothing but these fields
      expect(response.body).toEqual({
        data: [
          {
            id: first.id,
            name: 'Anggota Satu',
            nip: first.nip,
            jabatan: 'Ketua Tim',
            bidang: 'Biro SDM',
          },
          { id: second.id, name: 'Rina Pembina', nip: second.nip, jabatan: null, bidang: null },
        ],
      });
    }
    const self = await signedIn(app, first);
    expect((await self.get('/api/tim-kerja').expect(200)).body).toMatchObject({
      data: [{ id: first.id }, { id: second.id }],
    });
    await newAgent(app).get('/api/tim-kerja').expect(401);
  });

  it('FR-TK-1 shows a profile with the kontak, or the email without one', async () => {
    const agent = await signedIn(app, await createUser(app, ACTORS.pegawai_daerah));
    const anggota = await createUser(app, {
      ...ACTORS.tim_jf,
      name: 'Rina Pembina, S.ST.',
      jabatan: 'Ketua Tim Pembinaan JF',
      bidang: 'Biro SDM',
      kontak: '0812-0000-0000',
    });
    const response = await agent.get(`/api/tim-kerja/${anggota.id}`).expect(200);
    expect(response.body).toEqual({
      data: {
        id: anggota.id,
        name: 'Rina Pembina, S.ST.',
        nip: anggota.nip,
        jabatan: 'Ketua Tim Pembinaan JF',
        bidang: 'Biro SDM',
        kontak: '0812-0000-0000',
      },
    });

    const other = await createUser(app, ACTORS.tim_jf);
    const second = await agent.get(`/api/tim-kerja/${other.id}`).expect(200);
    expect(second.body).toMatchObject({ data: { kontak: other.email } });
  });

  it('FR-TK-1 answers 404 for everyone who is not an active Tim JF user', async () => {
    const agent = await signedIn(app, await createUser(app, ACTORS.pegawai_pusat));
    const others = [
      await createUser(app, { ...ACTORS.tim_jf, isActive: false }),
      await createUser(app, ACTORS.super_admin),
      await createUser(app, ACTORS.pegawai_daerah),
      await createUser(app, ACTORS.admin_satker),
    ];
    for (const id of [...others.map((user) => user.id), 0, 'abc', '99999999999999999999']) {
      const response = await agent.get(`/api/tim-kerja/${id}`);
      expect([id, response.status, response.body]).toEqual([
        id,
        404,
        { message: 'Halaman tidak ditemukan.' },
      ]);
    }
  });
});
