import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserItem, UserListData } from '../api/users';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const META = { page: 1, perPage: 15, total: 1 };

async function open(path: string, handlers: Record<string, () => FakeResponse>) {
  const fetchMock = fakeApi(() => ACTORS.super_admin, handlers);
  const calls = (method: string) =>
    fetchMock.mock.calls
      .filter(([url, init]) => url.startsWith('/api/admin/') && (init?.method ?? 'GET') === method)
      .map(([url, init]) => [url, init?.body ? (JSON.parse(init.body as string) as object) : null]);
  return { ...(await openApp(path)), calls };
}

describe('Daftar User', () => {
  const user = (id: number, data: Partial<UserItem> = {}): UserItem => ({
    id,
    name: `User ${id}`,
    nip: `NIP-${id}`,
    email: `user${id}@example.test`,
    role: 'pegawai',
    roleLabel: 'Pegawai',
    isActive: true,
    satkerTipe: 'provinsi',
    satkerLabel: 'Provinsi',
    satkerKode: '3200',
    provinsiKode: '32',
    provinsi: 'Jawa Barat',
    ...data,
  });
  const list = (data: Partial<UserListData> = {}): FakeResponse => ({
    body: {
      data: [
        user(1),
        user(2, { isActive: false, satkerTipe: null, satkerKode: null, provinsiKode: null }),
      ],
      meta: META,
      filters: {
        role: [
          { value: 'pegawai', label: 'Pegawai' },
          { value: 'admin_satker', label: 'Admin Satuan Kerja Provinsi' },
        ],
        satker: [
          { value: 'provinsi', label: 'Provinsi' },
          { value: 'kosong', label: 'Satker belum diisi' },
        ],
        provinsi: [{ value: '32', label: '32 Jawa Barat' }],
      },
      satkerMissing: 1,
      ...data,
    },
  });

  it('FR-USR-1 shows the users and filters by role, satker and province in the address', async () => {
    const { wrapper, router, calls } = await open('/admin/users?role=pegawai', {
      'GET /api/admin/users': () => list(),
    });
    const [first, second] = wrapper.findAll('[data-user]');
    for (const text of ['User 1', 'NIP NIP-1', 'Provinsi', '(3200)', 'Jawa Barat', 'Aktif']) {
      expect(first.text()).toContain(text);
    }
    expect(second.get('.badge-muted').text()).toBe('Belum diisi');
    expect(second.get('.status-pill').text()).toBe('Nonaktif');
    expect(wrapper.get('[data-section="satker-missing"] a').attributes('href')).toBe(
      '/admin/users?satker=kosong',
    );

    expect(wrapper.get<HTMLSelectElement>('#user-role').element.value).toBe('pegawai');
    await wrapper.get('#user-satker').setValue('kosong');
    await wrapper.get('[role="search"]').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/admin/users?role=pegawai&satker=kosong');
    expect(calls('GET').at(-1)?.[0]).toBe('/api/admin/users?role=pegawai&satker=kosong');
  });

  it('FR-USR-1, FR-SATKER-3 saves one user once and shows the result', async () => {
    let answer: FakeResponse = { status: 422, body: { message: 'Wajib memiliki provinsi.' } };
    const { wrapper, calls } = await open('/admin/users', {
      'GET /api/admin/users': () => list(),
      'PATCH /api/admin/users/1': () => answer,
    });
    // The filter value is not a satker type
    expect(wrapper.findAll('#satker-1 option').map((option) => option.text())).toEqual([
      'Satker belum diisi',
      'Provinsi',
    ]);
    await wrapper.get('#role-1').setValue('admin_satker');
    await wrapper.get('#prov-1').setValue('');
    await wrapper.get('#aktif-1').setValue(false);
    const form = wrapper.get('[data-user="1"] form');
    void form.trigger('submit');
    await form.trigger('submit');
    await flushPromises();
    expect(calls('PATCH')).toEqual([
      [
        '/api/admin/users/1',
        {
          role: 'admin_satker',
          satkerTipe: 'provinsi',
          satkerKode: '3200',
          provinsiKode: '',
          isActive: false,
        },
      ],
    ]);
    expect(wrapper.get('[data-section="notice-error"]').text()).toBe(
      'User 1: Wajib memiliki provinsi.',
    );
    // What was typed stays
    expect(wrapper.get<HTMLSelectElement>('#role-1').element.value).toBe('admin_satker');

    answer = { body: { message: 'Data User 1 diperbarui.' } };
    await wrapper.get('[data-user="1"] form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[data-section="notice-success"]').text()).toBe('Data User 1 diperbarui.');
    expect(wrapper.get<HTMLSelectElement>('#role-1').element.value).toBe('pegawai');
  });

  it('FR-USR-1 has an empty state', async () => {
    const { wrapper } = await open('/admin/users?q=x', {
      'GET /api/admin/users': () => list({ data: [], satkerMissing: 0 }),
    });
    expect(wrapper.text()).toContain('Tidak ada user yang sesuai filter.');
    expect(wrapper.find('[data-section="satker-missing"]').exists()).toBe(false);
  });
  const BARU = {
    nip: '199204122015032009',
    name: 'Laras Sekar Arum',
    email: 'laras.arum@bps.go.id',
    role: 'admin_satker',
    jabatan: '',
    unitKerja: 'BPS Provinsi Jawa Barat',
    satkerTipe: 'provinsi',
    satkerKode: '3200',
    provinsiKode: '',
  };
  const fill = async (wrapper: Awaited<ReturnType<typeof open>>['wrapper']) => {
    await wrapper.get('#user-baru-nip').setValue(BARU.nip);
    await wrapper.get('#user-baru-name').setValue(BARU.name);
    await wrapper.get('#user-baru-email').setValue(BARU.email);
    await wrapper.get('#user-baru-unit').setValue(BARU.unitKerja);
    await wrapper.get('#user-baru-satker').setValue('provinsi');
    await wrapper.get('#user-baru-kode').setValue('3200');
  };

  it('stage 3: adds a user without a password, shows field errors and reloads the list', async () => {
    let answer: FakeResponse = {
      status: 422,
      body: { message: 'NIP sudah terdaftar.', errors: { nip: ['NIP sudah terdaftar.'] } },
    };
    const { wrapper, calls } = await open('/admin/users', {
      'GET /api/admin/users': () => list(),
      'POST /api/admin/users': () => answer,
    });
    const dialog = wrapper.get('dialog');
    expect(dialog.attributes('open')).toBeUndefined();
    await wrapper.get('[data-action="tambah-user"]').trigger('click');
    await flushPromises();
    expect(dialog.attributes('open')).toBeDefined();
    expect(dialog.text()).toContain('Tambah User');
    expect(dialog.find('input[type="password"]').exists()).toBe(false);
    expect(wrapper.get<HTMLSelectElement>('#user-baru-role').element.value).toBe('');

    await wrapper.get('#user-baru-role').setValue('admin_satker');
    await fill(wrapper);
    const form = wrapper.get('[data-form="tambah-user"]');
    void form.trigger('submit');
    await form.trigger('submit');
    await flushPromises();
    expect(calls('POST')).toEqual([['/api/admin/users', BARU]]);
    expect(wrapper.get('#user-baru-nip-error').text()).toBe('NIP sudah terdaftar.');
    expect(wrapper.get('#user-baru-nip').attributes('aria-invalid')).toBe('true');

    answer = { status: 201, body: { id: 9, message: 'User Laras Sekar Arum ditambahkan.' } };
    await form.trigger('submit');
    await flushPromises();
    expect(dialog.attributes('open')).toBeUndefined();
    expect(wrapper.get('[data-section="notice-success"]').text()).toBe(
      'User Laras Sekar Arum ditambahkan.',
    );
    expect(calls('GET').length).toBeGreaterThan(1);
  });

  it('stage 3: ?tambah=admin_satker opens the form with Admin Provinsi chosen', async () => {
    const { wrapper, router } = await open('/admin/users?tambah=admin_satker', {
      'GET /api/admin/users': () => list(),
    });
    const dialog = wrapper.get('dialog');
    expect(dialog.attributes('open')).toBeDefined();
    expect(dialog.text()).toContain('Tambah Admin Provinsi');
    expect(wrapper.get<HTMLSelectElement>('#user-baru-role').element.value).toBe('admin_satker');

    dialog.element.dispatchEvent(new Event('close'));
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('?tambah without a role opens the "Tambah User" form', async () => {
    const { wrapper, router } = await open('/admin/users?tambah', {
      'GET /api/admin/users': () => list(),
    });
    const dialog = wrapper.get('dialog');
    expect(dialog.attributes('open')).toBeDefined();
    expect(dialog.text()).toContain('Tambah User');
    expect(dialog.text()).not.toContain('Tambah Admin Provinsi');

    dialog.element.dispatchEvent(new Event('close'));
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('shows the role as a badge with the short names of the header', async () => {
    const { wrapper } = await open('/admin/users', {
      'GET /api/admin/users': () =>
        list({
          data: [
            user(1, { role: 'admin_satker', roleLabel: 'Admin Satuan Kerja Provinsi' }),
            user(2, { role: 'pimpinan', roleLabel: 'Pimpinan' }),
          ],
        }),
    });
    expect(wrapper.findAll('[data-user] .level-badge').map((badge) => badge.text())).toEqual([
      'Admin Provinsi',
      'Pimpinan',
    ]);
  });
});
