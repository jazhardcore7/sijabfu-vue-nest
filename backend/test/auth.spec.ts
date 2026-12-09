import { PrismaService } from '../src/prisma/prisma.service';
import {
  createTestApp,
  createUser,
  csrf,
  newAgent,
  post,
  signedIn,
  ssoLogin,
  ssoState,
  TEST_PASSWORD,
  type TestApp,
} from './support/app';

const NONAKTIF = 'Akun Anda dinonaktifkan. Hubungi Super Admin.';

describe('Authentication', () => {
  let app: TestApp;
  let prisma: PrismaService;
  const env = { ...process.env };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });
  afterEach(() => {
    process.env = { ...env };
  });
  afterAll(async () => {
    await app.close();
  });

  describe('FR-AUTH-1 SSO login', () => {
    it('signs in a known NIP and links the missing ssoId', async () => {
      const user = await createUser(app, { nip: '198501012010011001', role: 'tim_jf' });
      const agent = newAgent(app);

      const response = await ssoLogin(agent, user.nip);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        user: { nip: user.nip, role: 'tim_jf', roleLabel: 'Tim Pembinaan JF' },
        message: `Selamat datang di SIGMA JF, ${user.name}`,
      });
      await agent.get('/api/auth/me').expect(200);
      expect((await prisma.user.findUnique({ where: { id: user.id } }))?.ssoId).toBe(
        'fake-sso-0001',
      );
    });

    it('refuses an unknown NIP and creates no account', async () => {
      const before = await prisma.user.count();
      const agent = newAgent(app);

      const response = await ssoLogin(agent, '200001012024011001');

      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({
        errors: {
          nip: ['NIP 200001012024011001 belum terdaftar di SIJABFU. Hubungi Super Admin.'],
        },
      });
      await agent.get('/api/auth/me').expect(401);
      expect(await prisma.user.count()).toBe(before);
    });

    it('refuses an inactive user', async () => {
      const user = await createUser(app, { isActive: false });
      const agent = newAgent(app);

      const response = await ssoLogin(agent, user.nip);

      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({ message: NONAKTIF });
      await agent.get('/api/auth/me').expect(401);
    });

    it('refuses a wrong, missing or reused state', async () => {
      const user = await createUser(app);
      const agent = newAgent(app);
      const callback = (state?: string) =>
        agent.get('/api/auth/sso/callback').query({ nip: user.nip, ...(state ? { state } : {}) });

      const state = await ssoState(agent);
      await callback('state-palsu').expect(422);
      // The failed attempt used up the state
      await callback(state).expect(422);
      await callback().expect(422);
      await agent.get('/api/auth/me').expect(401);
    });

    it('refuses an empty NIP', async () => {
      const response = await ssoLogin(newAgent(app), '  ');
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({
        message: 'Login SSO gagal: identitas tidak diterima.',
      });
    });

    it('FR-USR-3 refuses the fake driver in production and names an unknown driver', async () => {
      process.env.NODE_ENV = 'production';
      const production = await newAgent(app).get('/api/auth/sso/redirect').expect(422);
      expect(production.body).toMatchObject({
        message: 'Driver SSO/SIMPEG "fake" tidak diizinkan di production.',
      });

      process.env.SSO_DRIVER = 'oidc';
      const unknown = await newAgent(app).get('/api/auth/sso/redirect').expect(422);
      expect(unknown.body).toMatchObject({ message: 'Driver "oidc" belum dikonfigurasi.' });
    });
  });

  describe('Demo accounts', () => {
    it('lists active directory accounts by role, and none in production', async () => {
      const active = await createUser(app, { nip: '196803121994031001', role: 'pimpinan' });
      const inactive = await createUser(app, {
        nip: '196907251995032001',
        role: 'pimpinan',
        isActive: false,
      });
      const outside = await createUser(app, { role: 'pimpinan' });

      const response = await newAgent(app).get('/api/auth/demo-accounts').expect(200);
      const { accounts } = response.body as { accounts: { nip: string }[] };
      const nips = accounts.map((a) => a.nip);
      expect(accounts).toContainEqual(
        expect.objectContaining({ nip: active.nip, role: 'pimpinan', roleLabel: 'Pimpinan' }),
      );
      expect(nips).not.toContain(inactive.nip);
      expect(nips).not.toContain(outside.nip);

      process.env.NODE_ENV = 'production';
      await newAgent(app).get('/api/auth/demo-accounts').expect(200, { accounts: [] });
    });
  });

  describe('FR-AUTH-3 local login', () => {
    it('signs in with NIP and password and never returns the hash', async () => {
      const user = await createUser(app);
      const agent = newAgent(app);

      const response = await post(agent, '/api/auth/login', {
        nip: user.nip,
        password: TEST_PASSWORD,
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        message: `Selamat datang di Portal Pembinaan JF BPS RI, ${user.name}`,
      });
      const me = await agent.get('/api/auth/me').expect(200);
      expect(me.text + response.text).not.toMatch(/password|argon2/i);
    });

    it('refuses a wrong password, an unknown NIP and empty fields', async () => {
      const user = await createUser(app);
      const wrong = 'NIP atau Password yang Anda masukkan tidak sesuai. Silahkan periksa kembali.';

      for (const nip of [user.nip, 'tidak-ada']) {
        const response = await post(newAgent(app), '/api/auth/login', { nip, password: 'salah' });
        expect(response.status).toBe(422);
        expect(response.body).toEqual({ message: wrong, errors: { nip: [wrong] } });
      }

      const empty = await post(newAgent(app), '/api/auth/login', {});
      expect(empty.status).toBe(422);
      expect(empty.body).toMatchObject({
        errors: {
          nip: ['Silahkan masukkan NIP Anda.'],
          password: ['Silahkan masukkan Password Anda.'],
        },
      });
    });

    it('refuses an inactive user', async () => {
      const user = await createUser(app, { isActive: false });
      const response = await post(newAgent(app), '/api/auth/login', {
        nip: user.nip,
        password: TEST_PASSWORD,
      });
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({ message: NONAKTIF });
    });

    it('obeys AUTH_LOCAL_ENABLED; SSO keeps working', async () => {
      const user = await createUser(app);
      process.env.AUTH_LOCAL_ENABLED = 'false';
      const agent = newAgent(app);

      await agent.get('/api/auth/config').expect(200, { localEnabled: false });
      const response = await post(agent, '/api/auth/login', {
        nip: user.nip,
        password: TEST_PASSWORD,
      });
      expect(response.status).toBe(422);
      expect(response.body).toMatchObject({
        message: 'Login dengan NIP dan password dinonaktifkan. Silakan gunakan LOGIN SSO.',
      });

      expect((await ssoLogin(agent, user.nip)).status).toBe(200);
    });
  });

  describe('FR-AUTH-4 login throttle', () => {
    it('answers 429 to the 6th attempt, per NIP, shared with the SSO callback', async () => {
      const user = await createUser(app);
      const agent = newAgent(app);
      const attempt = () => post(agent, '/api/auth/login', { nip: user.nip, password: 'salah' });

      for (let i = 1; i <= 5; i += 1) expect((await attempt()).status).toBe(422);

      const sixth = await attempt();
      expect(sixth.status).toBe(429);
      expect(sixth.body).toEqual({
        message: 'Terlalu banyak percobaan login. Coba lagi dalam satu menit.',
      });
      expect((await ssoLogin(agent, user.nip)).status).toBe(429);

      const other = await createUser(app);
      expect((await ssoLogin(agent, other.nip)).status).toBe(200);
    });

    it('answers 429 to the 6th SSO callback', async () => {
      const user = await createUser(app);
      const agent = newAgent(app);
      for (let i = 1; i <= 5; i += 1) expect((await ssoLogin(agent, user.nip)).status).toBe(200);
      expect((await ssoLogin(agent, user.nip)).status).toBe(429);
    });
  });

  describe('Session', () => {
    const sid = (header: unknown) => /sijabfu\.sid=([^;]+)/.exec(String(header))?.[1];

    it('uses an httpOnly SameSite=Lax cookie, and a new ID and CSRF token on login', async () => {
      const user = await createUser(app);
      const agent = newAgent(app);
      const first = await agent.get('/api/auth/csrf');
      const guestToken = (first.body as { csrfToken: string }).csrfToken;
      expect(String(first.headers['set-cookie'])).toMatch(/HttpOnly; SameSite=Lax/);

      const login = await ssoLogin(agent, user.nip);

      expect(sid(login.headers['set-cookie'])).toBeDefined();
      expect(sid(login.headers['set-cookie'])).not.toBe(sid(first.headers['set-cookie']));
      const userToken = await csrf(agent);
      expect(userToken).not.toBe(guestToken);
      await agent.post('/api/auth/logout').set('X-CSRF-Token', guestToken).expect(403);
      await agent.post('/api/auth/logout').set('X-CSRF-Token', userToken).expect(200);
    });

    it('destroys the session on logout, so the old cookie no longer works', async () => {
      const agent = newAgent(app);
      const login = await ssoLogin(agent, (await createUser(app)).nip);
      const cookie = `sijabfu.sid=${sid(login.headers['set-cookie'])}`;
      await newAgent(app).get('/api/auth/me').set('Cookie', cookie).expect(200);

      const logout = await post(agent, '/api/auth/logout');

      expect(logout.body).toEqual({ message: 'Anda telah berhasil logout.' });
      await newAgent(app).get('/api/auth/me').set('Cookie', cookie).expect(401);
    });

    it('signs a deactivated user out on the next request, also after reactivation', async () => {
      const user = await createUser(app);
      const agent = await signedIn(app, user);
      await agent.get('/api/auth/me').expect(200);

      await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
      await agent
        .get('/api/auth/me')
        .expect(401, { message: NONAKTIF, errors: { nip: [NONAKTIF] } });

      await prisma.user.update({ where: { id: user.id }, data: { isActive: true } });
      await agent.get('/api/auth/me').expect(401);
    });
  });

  describe('CSRF', () => {
    it('refuses state-changing requests without a valid token', async () => {
      const user = await createUser(app);
      const credentials = { nip: user.nip, password: TEST_PASSWORD };
      const guest = newAgent(app);
      await guest.post('/api/auth/login').send(credentials).expect(403);
      await csrf(guest);
      await guest.post('/api/auth/login').send(credentials).expect(403);
      await guest
        .post('/api/auth/login')
        .set('X-CSRF-Token', 'salah')
        .send(credentials)
        .expect(403);

      const agent = await signedIn(app, user);
      await agent.post('/api/auth/logout').expect(403);
      // A valid token of another session does not work either
      const foreign = await csrf(newAgent(app));
      await agent.post('/api/auth/logout').set('X-CSRF-Token', foreign).expect(403);
      await agent.get('/api/auth/me').expect(200);
    });
  });

  it('answers unknown routes and malformed JSON in the API error format', async () => {
    const agent = newAgent(app);
    const token = await csrf(agent);
    await agent.get('/api/tidak-ada').expect(404, { message: 'Halaman tidak ditemukan.' });
    await agent
      .post('/api/auth/login')
      .set('X-CSRF-Token', token)
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400, { message: 'Permintaan tidak valid.' });
  });
});
