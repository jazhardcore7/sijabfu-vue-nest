import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTORS, fakeApi, openApp } from '../test/app';
import { headerDatetime } from './datetime';

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

// Pelaporan Angka Kredit is for every pegawai, Pusat and Daerah
const PEGAWAI = [
  'Dashboard',
  'Pengajuan Usulan',
  'Pelacakan Status',
  'Pelaporan Angka Kredit',
  'Regulasi',
  'Tim Kerja',
  'Chat Box',
];
// Stage 2B: Admin Provinsi reads the reports of its province; Tim Kerja has no menu item
const SATKER = PEGAWAI.filter((label) => label !== 'Tim Kerja');
const MENUS: Record<keyof typeof ACTORS, string[]> = {
  pegawai_pusat: PEGAWAI,
  pegawai_daerah: PEGAWAI.filter((label) => label !== 'Pengajuan Usulan'),
  pegawai_tanpa_satker: PEGAWAI.filter((label) => label !== 'Pengajuan Usulan'),
  admin_satker: SATKER,
  // Stage 2A: Verifikasi opens from the dashboard and Monitoring instead
  tim_jf: [
    'Dashboard',
    'Monitoring Progress UKOM',
    'Pelaporan Angka Kredit',
    'Tabulasi',
    'Regulasi',
    'Chat Box',
  ],
  // Stage 3: no Sinkronisasi Data SSO, no Pelaporan Angka Kredit and no Chat Box
  super_admin: ['Dashboard', 'Monitoring Progress UKOM', 'Tabulasi', 'Regulasi', 'Daftar User'],
  // Stage 3: read-only, Regulasi is the reading page
  pimpinan: ['Dashboard', 'Monitoring Progress UKOM', 'Tabulasi', 'Regulasi'],
};

describe('FR-DASH-2 sidebar menus', () => {
  it.each(Object.keys(MENUS) as (keyof typeof ACTORS)[])(
    '%s sees exactly its menus and can open each of them',
    async (actor) => {
      fakeApi(() => ACTORS[actor]);
      const { wrapper, router } = await openApp('/dashboard');

      const links = wrapper.findAll('[data-menu-route]');
      expect(links.map((link) => link.text())).toEqual(MENUS[actor]);

      for (const link of links) {
        const name = link.attributes('data-menu-route');
        await router.push({ name });
        expect(router.currentRoute.value.name).toBe(name);
        expect(wrapper.findAll('.sidebar-nav-item.active')).toHaveLength(1);
      }
    },
  );
});

describe('FR-DASH-1 layout', () => {
  it('shows navbar, bell, profile with level badge, logout and theme toggle', async () => {
    fakeApi(() => ACTORS.admin_satker);
    const { wrapper } = await openApp('/regulasi');

    for (const part of ['navbar', 'notification-bell', 'profile-menu', 'logout', 'theme-toggle']) {
      expect(wrapper.findAll(`[data-layout="${part}"]`)).toHaveLength(1);
    }
    const badge = wrapper.get('.level-badge');
    expect(badge.attributes('data-level')).toBe('admin_satker');
    // Short in the header (stage 2B); the profile menu keeps the full role name
    expect(badge.text()).toBe('Admin Provinsi');
    expect(wrapper.get('.profile-panel-meta').text()).toContain(
      'Tingkatan: Admin Satuan Kerja Provinsi',
    );
    expect(wrapper.get('.profile-name').text()).toBe('Nama Panjang Sekali');
    expect(wrapper.get('.breadcrumb-current').text()).toBe('Regulasi');
    expect(document.title).toBe('Portal JF BPS RI - Regulasi');
  });

  it('calls Tim JF "Admin JF" in the header badge only, and still opens Verifikasi', async () => {
    fakeApi(() => ACTORS.tim_jf, {
      'GET /api/verifikasi': () => ({
        body: { data: [], meta: { page: 1, perPage: 15, total: 0 }, filters: {} },
      }),
    });
    const { wrapper, router } = await openApp('/verifikasi');
    expect(wrapper.get('.level-badge').text()).toBe('Admin JF');
    expect(wrapper.get('.profile-panel-meta').text()).toContain('Tingkatan: Tim Pembinaan JF');
    expect(router.currentRoute.value.name).toBe('verifikasi.index');
    expect(wrapper.get('h1').text()).toContain('Verifikasi Berkas Usulan Pegawai');
    expect(wrapper.find('[data-menu-route="verifikasi.index"]').exists()).toBe(false);

    await router.push({ name: 'verifikasi.show', params: { id: 5 } });
    expect(router.currentRoute.value.name).toBe('verifikasi.show');
  });

  it.each([
    ['super_admin', 'Super Admin', 'Tingkatan: Super Admin'],
    ['pimpinan', 'Pimpinan', 'Tingkatan: Pimpinan'],
  ] as const)('gives %s its header badge', async (actor, label, tingkatan) => {
    fakeApi(() => ACTORS[actor]);
    const { wrapper } = await openApp('/regulasi');
    const badge = wrapper.get('.level-badge');
    expect([badge.attributes('data-level'), badge.text()]).toEqual([actor, label]);
    expect(wrapper.get('.profile-panel-meta').text()).toContain(tingkatan);
  });

  it('opens the sidebar as a drawer; overlay click, Esc and navigation close it', async () => {
    fakeApi(() => ACTORS.tim_jf);
    const { wrapper, router } = await openApp('/dashboard');
    const menu = wrapper.get('.mobile-menu-btn');
    const isOpen = () => wrapper.get('#sidebar').classes('open');
    const open = async () => {
      await menu.trigger('click');
      expect(isOpen()).toBe(true);
      expect(menu.attributes('aria-expanded')).toBe('true');
    };

    await open();
    await wrapper.get('.sidebar-overlay').trigger('click');
    expect(isOpen()).toBe(false);

    await open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(isOpen()).toBe(false);

    await open();
    await router.push('/monitoring');
    await flushPromises();
    expect(isOpen()).toBe(false);
  });

  it('closes a navbar menu with Esc (focus returns to its button) and an outside click', async () => {
    fakeApi(() => ACTORS.tim_jf);
    const { wrapper } = await openApp('/dashboard');
    const profile = wrapper.get<HTMLDetailsElement>('[data-layout="profile-menu"]').element;

    profile.open = true;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(profile.open).toBe(false);
    expect(document.activeElement).toBe(profile.querySelector('summary'));

    profile.open = true;
    await wrapper.get('main').trigger('click');
    expect(profile.open).toBe(false);
  });

  it('logs out with the CSRF token and shows the message on the login page', async () => {
    let signedIn = true;
    const fetchMock = fakeApi(() => (signedIn ? ACTORS.tim_jf : null), {
      'POST /api/auth/logout': () => {
        signedIn = false;
        return { body: { message: 'Anda telah berhasil logout.' } };
      },
    });
    const { wrapper, router } = await openApp('/dashboard');

    await wrapper.get('[data-layout="logout"]').trigger('submit');
    await flushPromises();

    const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/logout');
    expect(call?.[1]?.headers).toMatchObject({ 'X-CSRF-Token': 'token-uji' });
    expect(router.currentRoute.value.name).toBe('login');
    expect(wrapper.get('.alert').text()).toBe('Anda telah berhasil logout.');
  });

  it('formats the clock in Asia/Jakarta', () => {
    expect(headerDatetime(new Date('2026-12-03T17:05:00Z'))).toBe('Jumat, 4 Des 2026 00:05');
  });
});

describe('FR-DASH-6 theme', () => {
  it('toggles data-theme and remembers the choice', async () => {
    fakeApi(() => null);
    document.documentElement.setAttribute('data-theme', 'light');
    const { wrapper } = await openApp('/login');

    await wrapper.get('.theme-toggle').trigger('click');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('sijabfu-theme')).toBe('dark');

    await wrapper.get('.theme-toggle').trigger('click');
    expect(localStorage.getItem('sijabfu-theme')).toBe('light');
  });
});
