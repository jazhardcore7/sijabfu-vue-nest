import { Controller, Get } from '@nestjs/common';
import { Roles } from '../src/common/decorators';
import type { Role, StatusKey } from '../src/common/domain';
import {
  ACTORS,
  createTestApp,
  createUser,
  createUsulan,
  csrf,
  newAgent,
  signedIn,
  type Actor,
  type TestApp,
} from './support/app';

/**
 * These test-only routes exercise the real guards with the role groups of PRD 3.2; each phase adds
 * its own routes to the matrix. Pengajuan also depends on the satker: see pengajuan.spec.ts.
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

const ALL: Role[] = ['pegawai', 'admin_satker', 'tim_jf', 'super_admin', 'pimpinan'];
const STAFF: Role[] = ['tim_jf', 'super_admin'];
/** Stage 3: Pimpinan reads Monitoring and Tabulasi, nothing more. */
const BACA: Role[] = [...STAFF, 'pimpinan'];
const MATRIX: [string, Role[]][] = [
  ['/api/auth/me', ALL],
  ['/api/pelacakan', ['pegawai']],
  ['/api/angka-kredit', ['pegawai']],
  ['/api/satker/pegawai', ['admin_satker']],
  ['/api/satker/usulan', ['admin_satker']],
  ['/api/satker/pelacakan', ['admin_satker']],
  ['/api/satker/angka-kredit', ['admin_satker']],
  ['/api/verifikasi', ['tim_jf', 'super_admin']],
  ['/api/monitoring', BACA],
  ['/api/laporan-angka-kredit', STAFF],
  ['/api/tabulasi', BACA],
  ['/api/tabulasi/ekspor', BACA],
  ['/api/regulasi', ALL],
  ['/api/admin/regulasi', STAFF],
  ['/api/tim-kerja', ALL],
  ['/api/chat', ['pegawai', 'admin_satker']],
  ['/api/chat/unread-count', ALL],
  ['/api/messenger', STAFF],
  ['/api/notifications', ALL],
  ['/api/dashboard', ALL],
  ['/api/admin/users', ['super_admin']],
  ['/api/test/any', ALL],
  ['/api/test/pegawai', ['pegawai']],
  ['/api/test/admin-satker', ['admin_satker']],
  ['/api/test/chat', ['pegawai', 'admin_satker']],
  ['/api/test/staf', ['tim_jf', 'super_admin']],
  ['/api/test/super-admin', ['super_admin']],
];
/** Other routes of PRD 3.2, with the answer for an allowed role: no such record, or an empty form. */
const OTHER_ROUTES: [
  'get' | 'post' | 'put' | 'patch' | 'delete',
  string,
  (Role | Actor)[],
  number,
][] = [
  // FR-SATKER-6, FR-SATKER-7: only Pegawai Pusat
  ['get', '/api/pengajuan', ['pegawai_pusat'], 200],
  ['get', '/api/pengajuan/baru', ['pegawai_pusat'], 200],
  ['get', '/api/pengajuan/99999', ['pegawai_pusat'], 404],
  ['post', '/api/pengajuan', ['pegawai_pusat'], 422],
  // The empty body is refused before the proposal is looked up
  ['post', '/api/pengajuan/99999', ['pegawai_pusat'], 422],
  ['post', '/api/pengajuan/99999/kirim-ulang', ['pegawai_pusat'], 404],
  ['post', '/api/pengajuan/sinkron', ['pegawai_pusat'], 200],
  // Pelacakan Status: every pegawai, own sent proposals only (pelacakan.spec.ts)
  ['get', '/api/pelacakan/99999', ['pegawai'], 404],
  // Pelaporan Angka Kredit: every pegawai, own data only (angka-kredit.spec.ts)
  ['post', '/api/angka-kredit/sinkron', ['pegawai'], 200],
  ['post', '/api/angka-kredit/laporan', ['pegawai'], 422],
  ['get', '/api/angka-kredit/laporan/2026/bukti', ['pegawai'], 404],
  ['post', '/api/angka-kredit/laporan/2026/kirim-ulang', ['pegawai'], 404],
  // Review of the reports (laporan-angka-kredit.spec.ts)
  ['get', '/api/laporan-angka-kredit/99999', STAFF, 404],
  ['get', '/api/laporan-angka-kredit/99999/bukti', STAFF, 404],
  ['post', '/api/laporan-angka-kredit/99999/review', STAFF, 422],
  ['get', '/api/satker/pegawai/99999', ['admin_satker'], 404],
  ['post', '/api/satker/pegawai/99999/sinkron', ['admin_satker'], 404],
  ['post', '/api/satker/usulan', ['admin_satker'], 422],
  ['get', '/api/satker/usulan/99999', ['admin_satker'], 404],
  ['post', '/api/satker/usulan/99999', ['admin_satker'], 404],
  ['post', '/api/satker/usulan/99999/kirim-ulang', ['admin_satker'], 404],
  ['get', '/api/satker/pelacakan/99999', ['admin_satker'], 404],
  // Pelaporan Angka Kredit of the province, read-only (laporan-angka-kredit.spec.ts)
  ['get', '/api/satker/angka-kredit/99999', ['admin_satker'], 404],
  ['get', '/api/satker/angka-kredit/99999/bukti', ['admin_satker'], 404],
  ['get', '/api/verifikasi/99999', STAFF, 404],
  ['put', '/api/verifikasi/99999/pemeriksaan', STAFF, 422],
  ['post', '/api/verifikasi/99999/keputusan', STAFF, 422],
  ['post', '/api/monitoring/99999/tetapkan', STAFF, 404],
  ['post', '/api/monitoring/99999/selesaikan', STAFF, 404],
  // Super Admin only, refused with the text of the state machine: monitoring.spec.ts
  ['post', '/api/monitoring/99999/rollback', STAFF, 404],
  // Who may open a file that exists depends on the proposal: files.spec.ts
  ['get', '/api/files/berkas/99999', ALL, 404],
  ['get', '/api/regulasi/99999/file', ALL, 404],
  ['post', '/api/admin/regulasi', STAFF, 422],
  ['put', '/api/admin/regulasi/99999', STAFF, 422],
  ['delete', '/api/admin/regulasi/99999', STAFF, 404],
  ['get', '/api/tim-kerja/99999', ALL, 404],
  ['post', '/api/chat', ['pegawai', 'admin_satker'], 422],
  ['get', '/api/messenger/99999', STAFF, 404],
  ['post', '/api/messenger/99999', STAFF, 422],
  ['post', '/api/notifications/99999/read', ALL, 404],
  ['post', '/api/notifications/read-all', ALL, 200],
  ['post', '/api/admin/users', ['super_admin'], 422],
  ['patch', '/api/admin/users/99999', ['super_admin'], 422],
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

  it.each(Object.keys(ACTORS) as Actor[])('%s changes exactly its data', async (actor) => {
    const agent = await signedIn(app, await createUser(app, ACTORS[actor]));
    const token = await csrf(agent);

    for (const [method, url, roles, allowed] of OTHER_ROUTES) {
      const { status } = await agent[method](url).set('X-CSRF-Token', token);
      const expected = [actor, ACTORS[actor].role].some((key) => roles.includes(key))
        ? allowed
        : 403;
      expect([method, url, status]).toEqual([method, url, expected]);
    }
  });

  it('FR-SATKER-19 covers every API route', () => {
    const { router } = app.getHttpAdapter().getInstance() as {
      router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] };
    };
    const tested = [
      ...MATRIX.map(([url]) => ['get', url] as const),
      ...OTHER_ROUTES.map(([method, url]) => [method, url] as const),
    ];
    const missing = router.stack
      .flatMap(({ route }) =>
        route ? Object.keys(route.methods).map((method) => [method, route.path] as const) : [],
      )
      // auth.spec.ts; the test-only routes are not part of the app
      .filter(([, path]) => !/^\/api\/(auth|test)\//.test(path))
      .filter(([method, path]) => {
        const pattern = new RegExp(`^${path.replace(/:\w+/g, '[^/]+')}$`);
        return !tested.some(([verb, url]) => verb === method && pattern.test(url));
      });
    expect(router.stack.length).toBeGreaterThan(40);
    expect(missing).toEqual([]);
  });

  it('answers 401 to guests on every route, and lets them use the login routes', async () => {
    for (const [url] of MATRIX) await newAgent(app).get(url).expect(401);
    for (const [method, url] of OTHER_ROUTES) await newAgent(app)[method](url).expect(401);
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

  it('Pimpinan has its label, is not staff and may not change Monitoring', async () => {
    const agent = await signedIn(app, await createUser(app, ACTORS.pimpinan));
    const response = await agent.get('/api/auth/me').expect(200);
    expect(response.body).toMatchObject({ user: { role: 'pimpinan', roleLabel: 'Pimpinan' } });
    await agent.get('/api/test/staf').expect(403);
    const token = await csrf(agent);
    for (const action of ['tetapkan', 'selesaikan', 'rollback']) {
      await agent.post(`/api/monitoring/99999/${action}`).set('X-CSRF-Token', token).expect(403);
    }
  });

  it('stage 3: Sinkronisasi Data SSO is gone', async () => {
    const agent = await signedIn(app, await createUser(app, ACTORS.super_admin));
    const token = await csrf(agent);
    await agent.get('/api/admin/sso-sync').expect(404);
    await agent.post('/api/admin/sso-sync').set('X-CSRF-Token', token).expect(404);
  });

  describe('canSubmitUsulan (menu Pengajuan Usulan)', () => {
    const canSubmit = async (
      actor: Actor,
      usulan?: { statusKey: StatusKey | null; own: boolean },
    ) => {
      const user = await createUser(app, ACTORS[actor]);
      if (usulan) {
        const submitter = usulan.own ? user : await createUser(app, ACTORS.admin_satker);
        await createUsulan(app, user, usulan.statusKey, { submittedById: submitter.id });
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
      ['pimpinan', false],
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
