import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';
import { intendedPath } from './intended';

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

const NONAKTIF = 'Akun Anda dinonaktifkan. Hubungi Super Admin.';
const deactivated: FakeResponse = {
  status: 401,
  body: { message: NONAKTIF, errors: { nip: [NONAKTIF] } },
};

describe('Route guards', () => {
  it('sends guests to the login page without a message and remembers the page', async () => {
    fakeApi(() => null);
    const { wrapper, router } = await openApp('/monitoring');

    expect(router.currentRoute.value.name).toBe('login');
    expect(router.currentRoute.value.query.redirect).toBe('/monitoring');
    expect(wrapper.find('.alert').exists()).toBe(false);
  });

  it('sends signed-in users from the login page and / to the dashboard', async () => {
    fakeApi(() => ACTORS.tim_jf);
    const { router } = await openApp('/login');
    expect(router.currentRoute.value.path).toBe('/dashboard');
    await router.push('/');
    expect(router.currentRoute.value.path).toBe('/dashboard');
  });

  const STAFF = ['tim_jf', 'super_admin'];
  // Stage 3: Pimpinan reads Monitoring and Tabulasi
  const BACA = [...STAFF, 'pimpinan'];
  it.each<[string, string[]]>([
    ['/pengajuan', ['pegawai_pusat']],
    ['/pelacakan-status', ['pegawai_pusat', 'pegawai_daerah', 'pegawai_tanpa_satker']],
    ['/satker/pengajuan', ['admin_satker']],
    ['/satker/pengajuan/pilih-pegawai', ['admin_satker']],
    ['/satker/pelacakan', ['admin_satker']],
    ['/chat', ['pegawai_pusat', 'pegawai_daerah', 'pegawai_tanpa_satker', 'admin_satker']],
    ['/verifikasi', STAFF],
    ['/monitoring', BACA],
    ['/tabulasi', BACA],
    ['/laporan-angka-kredit', STAFF],
    ['/admin/regulasi', STAFF],
    ['/messenger', STAFF],
    ['/admin/users', ['super_admin']],
    ['/regulasi', Object.keys(ACTORS)],
    ['/tim-kerja', Object.keys(ACTORS)],
    ['/alur-layanan', Object.keys(ACTORS)],
  ])('%s opens only for %j', async (path, allowed) => {
    for (const [actor, user] of Object.entries(ACTORS)) {
      fakeApi(() => user);
      const { wrapper, router } = await openApp(path);
      expect([actor, router.currentRoute.value.path]).toEqual([
        actor,
        allowed.includes(actor) ? path : '/403',
      ]);
      wrapper.unmount();
    }
  });

  it('stage 3: has no Sinkronisasi Data SSO page any more', async () => {
    fakeApi(() => ACTORS.super_admin);
    const { wrapper, router } = await openApp('/admin/sso-sync');
    expect(router.resolve('/admin/sso-sync').name).toBe('not-found');
    expect(wrapper.get('.empty-state-title').text()).toBe('404 - Halaman tidak ditemukan');
  });

  it('shows the 404 page for an unknown address', async () => {
    fakeApi(() => ACTORS.tim_jf);
    const { wrapper } = await openApp('/tidak/ada');
    expect(wrapper.get('.empty-state-title').text()).toBe('404 - Halaman tidak ditemukan');
  });

  it('signs a deactivated user out at the next page, with the reason', async () => {
    let me: AuthUser | FakeResponse = ACTORS.tim_jf;
    fakeApi(() => me);
    const { wrapper, router } = await openApp('/dashboard');

    me = deactivated;
    await router.push('/monitoring');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('login');
    expect(wrapper.get('.alert--error').text()).toBe(NONAKTIF);
  });

  it('gives the reason after a page reload too', async () => {
    fakeApi(() => deactivated);
    const { wrapper } = await openApp('/dashboard');
    expect(wrapper.get('.alert--error').text()).toBe(NONAKTIF);
  });
});

describe('Login pages', () => {
  it('FR-AUTH-1 goes through the SSO simulation and opens the remembered page', async () => {
    let me: AuthUser | null = null;
    const fetchMock = fakeApi(() => me, {
      'GET /api/auth/sso/redirect': () => ({ body: { url: '/sso-simulasi?state=abc' } }),
      'GET /api/auth/sso/callback': () => {
        me = ACTORS.tim_jf;
        return { body: { user: me, message: 'Selamat datang di SIGMA JF, Uji' } };
      },
    });
    const { wrapper, router } = await openApp('/monitoring');

    await wrapper.get('[data-action="login-sso"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('sso-simulasi');

    await wrapper.get('#nip').setValue('123');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      '/api/auth/sso/callback?state=abc&nip=123',
    );
    expect(router.currentRoute.value.path).toBe('/monitoring');
    expect(wrapper.get('.alert--success').text()).toBe('Selamat datang di SIGMA JF, Uji');
  });

  it('FR-AUTH-1 returns to the login page with the reason when SSO refuses', async () => {
    const message = 'NIP 123 belum terdaftar di SIJABFU. Hubungi Super Admin.';
    fakeApi(() => null, {
      'GET /api/auth/sso/callback': () => ({ status: 422, body: { message } }),
    });
    const { wrapper, router } = await openApp('/sso-simulasi?state=abc');

    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('login');
    expect(wrapper.get('.alert--error').text()).toBe(message);
  });

  it('FR-AUTH-3 hides the NIP and password form when local login is off', async () => {
    fakeApi(() => null, { 'GET /api/auth/config': () => ({ body: { localEnabled: false } }) });
    const { wrapper } = await openApp('/login');

    expect(wrapper.find('#loginForm').exists()).toBe(false);
    expect(wrapper.get('.auth-title').text()).toBe('Silahkan Masuk dengan Akun SSO BPS');
    expect(wrapper.text()).toContain('LOGIN SSO');
  });

  it('FR-AUTH-2, FR-AUTH-3 starts with empty fields and shows the server message', async () => {
    const message = 'NIP atau Password yang Anda masukkan tidak sesuai. Silahkan periksa kembali.';
    const fetchMock = fakeApi(() => null, {
      'POST /api/auth/login': () => ({ status: 422, body: { message } }),
    });
    const { wrapper } = await openApp('/login');
    const nip = wrapper.get<HTMLInputElement>('#nipInput');
    const password = wrapper.get<HTMLInputElement>('#passwordInput');
    expect([nip.element.value, password.element.value]).toEqual(['', '']);

    await nip.setValue('123');
    await password.setValue('salah');
    // A double click sends one request
    void wrapper.get('#loginForm').trigger('submit');
    await wrapper.get('#loginForm').trigger('submit');
    await flushPromises();

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/login')).toHaveLength(1);
    expect(wrapper.get('.alert--error').text()).toBe(message);
    expect(nip.element.value).toBe('123');
  });
});

it('accepts only internal paths as the page after login', () => {
  expect(intendedPath('/monitoring?page=2')).toBe('/monitoring?page=2');
  for (const value of ['//evil.test', '/\\evil.test', 'https://evil.test', 'x', null, undefined]) {
    expect(intendedPath(value)).toBe('/dashboard');
  }
});
