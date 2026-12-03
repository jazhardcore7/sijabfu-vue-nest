import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SsoSyncData, UserItem, UserListData } from '../api/users';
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
});

describe('Sinkronisasi Data SSO', () => {
  const log: SsoSyncData['data'][number] = {
    id: 3,
    startedAt: '2026-11-20T02:00:00.000Z',
    finishedAt: null,
    createdCount: 4,
    updatedCount: 7,
    failedCount: 2,
    satkerMissingCount: 1,
    triggeredBy: 'Super Satu',
    error: '<b>Email bentrok</b>',
  };
  const history = (data: SsoSyncData['data']): FakeResponse => ({
    body: { data, meta: { ...META, total: data.length }, driver: 'fake' },
  });

  it('FR-USR-2 lists the runs, with the way to users without satker', async () => {
    const { wrapper } = await open('/admin/sso-sync', {
      'GET /api/admin/sso-sync': () => history([log]),
    });
    const row = wrapper.get('[data-log="3"]');
    for (const text of ['20 Nov 2026 09:00', 'Belum selesai', 'Super Satu', log.error]) {
      expect(row.text()).toContain(text);
    }
    expect(row.get('[data-satker-missing="1"] a').attributes('href')).toBe(
      '/admin/users?satker=kosong',
    );
    expect(wrapper.text()).toContain('Driver: fake');
  });

  it('FR-USR-2 runs after the confirmation, reloads the history and shows the result', async () => {
    let runs: SsoSyncData['data'] = [];
    let ok = true;
    const { wrapper, calls } = await open('/admin/sso-sync', {
      'GET /api/admin/sso-sync': () => history(runs),
      'POST /api/admin/sso-sync': () => {
        runs = [log];
        return { body: { ok, message: ok ? 'Sinkronisasi selesai' : 'Sinkronisasi gagal' } };
      },
    });
    expect(wrapper.text()).toContain('Belum pernah sinkronisasi.');
    const run = async () => {
      await wrapper.get('[data-action="sinkronkan"]').trigger('click');
      void wrapper.get('[data-action="sinkronkan-ya"]').trigger('click');
      await wrapper.get('[data-action="sinkronkan-ya"]').trigger('click');
      await flushPromises();
    };
    await run();
    expect(calls('POST')).toHaveLength(1);
    expect(wrapper.get('[data-section="notice-success"]').text()).toBe('Sinkronisasi selesai');
    expect(wrapper.find('[data-log="3"]').exists()).toBe(true);

    ok = false;
    await run();
    expect(wrapper.get('[data-section="notice-error"]').text()).toBe('Sinkronisasi gagal');
  });
});
