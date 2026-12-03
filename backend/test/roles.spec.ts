import { Controller, Get } from '@nestjs/common';
import { Roles } from '../src/common/decorators';
import type { Role } from '../src/common/domain';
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

/**
 * No product route is limited to a role yet. These test-only routes exercise the real guards with
 * the role groups of PRD 3.2; later phases add the real routes to the matrix.
 */
@Controller('test')
class RoleRoutesController {
  @Get('any')
  any() {
    return {};
  }

  @Roles('pegawai')
  @Get('pegawai')
  pegawai() {
    return {};
  }

  @Roles('admin_satker')
  @Get('admin-satker')
  adminSatker() {
    return {};
  }

  @Roles('pegawai', 'admin_satker')
  @Get('chat')
  chat() {
    return {};
  }

  @Roles('tim_jf', 'super_admin')
  @Get('staf')
  staf() {
    return {};
  }

  @Roles('super_admin')
  @Get('super-admin')
  superAdmin() {
    return {};
  }
}

const ALL: Role[] = ['pegawai', 'admin_satker', 'tim_jf', 'super_admin'];
const MATRIX: [string, Role[]][] = [
  ['/api/auth/me', ALL],
  ['/api/test/any', ALL],
  ['/api/test/pegawai', ['pegawai']],
  ['/api/test/admin-satker', ['admin_satker']],
  ['/api/test/chat', ['pegawai', 'admin_satker']],
  ['/api/test/staf', ['tim_jf', 'super_admin']],
  ['/api/test/super-admin', ['super_admin']],
];

describe('FR-RBAC-1 role guards', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await createTestApp([RoleRoutesController]);
  });
  afterAll(async () => {
    await app.close();
  });

  it.each(Object.keys(ACTORS) as Actor[])('%s reaches exactly its routes', async (actor) => {
    const agent = await signedIn(app, await createUser(app, ACTORS[actor]));

    for (const [url, roles] of MATRIX) {
      const allowed = roles.includes(ACTORS[actor].role);
      const response = await agent.get(url);
      expect([url, response.status]).toEqual([url, allowed ? 200 : 403]);
      if (!allowed) {
        expect(response.body).toEqual({
          message: 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.',
        });
      }
    }
  });

  it('answers 401 to guests on every route, and lets them use the login routes', async () => {
    for (const [url] of MATRIX) await newAgent(app).get(url).expect(401);
    for (const url of ['csrf', 'config', 'sso/redirect']) {
      await newAgent(app).get(`/api/auth/${url}`).expect(200);
    }
  });

  it('FR-SATKER-1 Admin Satker has its label and is not staff', async () => {
    const agent = await signedIn(app, await createUser(app, ACTORS.admin_satker));
    const response = await agent.get('/api/auth/me').expect(200);
    expect(response.body).toMatchObject({
      user: { role: 'admin_satker', roleLabel: 'Admin Satuan Kerja Provinsi' },
    });
    await agent.get('/api/test/staf').expect(403);
  });

  describe('canSubmitUsulan (menu Pengajuan Usulan)', () => {
    const canSubmit = async (actor: Actor, usulan?: { statusKey: string | null; own: boolean }) => {
      const user = await createUser(app, ACTORS[actor]);
      if (usulan) {
        const submitter = usulan.own ? user : await createUser(app, ACTORS.admin_satker);
        await app.get(PrismaService).usulan.create({
          data: {
            userId: user.id,
            submittedById: submitter.id,
            namaLengkap: user.name,
            nip: user.nip,
            email: user.email,
            jabatanFungsional: 'Statistisi',
            jenisUsulan: 'Inpassing',
            nomorSurat: '1',
            halSurat: 'Uji',
            satuanKerja: 'Uji',
            statusKey: usulan.statusKey,
          },
        });
      }
      const agent = await signedIn(app, user);
      const response = await agent.get('/api/auth/me').expect(200);
      return (response.body as { user: { canSubmitUsulan: boolean } }).user.canSubmitUsulan;
    };

    it.each<[Actor, boolean]>([
      ['pegawai_pusat', true],
      ['pegawai_daerah', false],
      ['pegawai_tanpa_satker', false],
      ['admin_satker', false],
      ['tim_jf', false],
      ['super_admin', false],
    ])('FR-SATKER-7 %s: %s', async (actor, expected) => {
      expect(await canSubmit(actor)).toBe(expected);
    });

    it('FR-SATKER-6 lets a Pegawai Daerah finish only an active proposal of their own', async () => {
      expect(await canSubmit('pegawai_daerah', { statusKey: null, own: true })).toBe(true);
      expect(await canSubmit('pegawai_daerah', { statusKey: 'perbaikan', own: true })).toBe(true);
      expect(await canSubmit('pegawai_daerah', { statusKey: 'selesai', own: true })).toBe(false);
      expect(await canSubmit('pegawai_daerah', { statusKey: null, own: false })).toBe(false);
    });
  });
});
