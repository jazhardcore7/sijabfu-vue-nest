import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  DashboardData,
  PegawaiDashboardData,
  SatkerDashboardData,
  StaffDashboardData,
} from '../api/dashboard';
import type { AuthUser } from '../stores/auth';
import type { NotificationItem } from '../stores/notifications';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const notification = (id: number, data: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  judul: `Judul ${id}`,
  pesan: `Pesan ${id}`,
  url: '/pelacakan-status',
  read: false,
  createdAt: '2026-12-03T05:12:00.000Z',
  ...data,
});

async function open(
  path: string,
  user: AuthUser,
  handlers: Record<string, () => FakeResponse> = {},
) {
  const fetchMock = fakeApi(() => user, handlers);
  const calls = (method: string) =>
    fetchMock.mock.calls
      .filter(([, init]) => (init?.method ?? 'GET') === method)
      .map(([url]) => url);
  return { ...(await openApp(path)), calls };
}
const dashboard = (user: AuthUser, data: DashboardData, handlers = {}) =>
  open('/dashboard', user, { 'GET /api/dashboard': () => ({ body: data }), ...handlers });

async function click(wrapper: VueWrapper, selector: string) {
  await wrapper.get(selector).trigger('click');
  await flushPromises();
}

describe('FR-NOT-1 bell', () => {
  const bell = (data: NotificationItem[], unread: number): FakeResponse => ({
    body: { data, unread },
  });

  it('FR-NOT-1 shows the unread count, capped at 99+, and the items as text', async () => {
    const html = '<img src=x onerror=alert(1)>';
    const { wrapper } = await open('/alur-layanan', ACTORS.tim_jf, {
      'GET /api/notifications': () =>
        bell([notification(2, { pesan: html }), notification(1, { read: true })], 100),
    });
    const count = wrapper.get('.notif-count');
    expect([count.text(), count.attributes('data-count')]).toEqual(['99+', '100']);
    expect(wrapper.get('.notif-bell-btn').attributes('aria-label')).toBe(
      'Notifikasi (100 belum dibaca)',
    );
    const items = wrapper.findAll('.notif-item');
    expect(items.map((item) => item.classes('is-unread'))).toEqual([true, false]);
    expect(items[0].get('.notif-item-body').text()).toBe(html);
    expect(items[0].find('img').exists()).toBe(false);
    expect(items[0].text()).toContain('Belum dibaca:');
    expect(items[0].get('.notif-item-time').text()).toBe('03 Des 2026 12:12');
  });

  it('FR-NOT-1 has an empty state', async () => {
    const { wrapper } = await open('/alur-layanan', ACTORS.pegawai_pusat, {
      'GET /api/notifications': () => bell([], 0),
    });
    expect(wrapper.get('.notif-empty').text()).toBe('Belum ada notifikasi');
    expect(wrapper.find('[data-action="baca-semua"]').exists()).toBe(false);
  });

  it('FR-NOT-1 opening one marks it read, closes the menu and goes to its page', async () => {
    let read = false;
    const { wrapper, router, calls } = await open('/alur-layanan', ACTORS.pegawai_pusat, {
      'GET /api/notifications': () => bell([notification(7, { read })], read ? 0 : 1),
      'POST /api/notifications/7/read': () => {
        read = true;
        return { body: { url: '/pelacakan-status' } };
      },
    });
    const details = wrapper.get<HTMLDetailsElement>('[data-layout="notification-bell"]').element;
    details.open = true;
    await click(wrapper, '[data-notification="7"]');

    expect(calls('POST')).toEqual(['/api/notifications/7/read']);
    expect(router.currentRoute.value.path).toBe('/pelacakan-status');
    expect(details.open).toBe(false);
    expect(wrapper.get('.notif-count').text()).toBe('0');
  });

  it('FR-NOT-1 never leaves the app', async () => {
    const { wrapper, router } = await open('/alur-layanan', ACTORS.pegawai_pusat, {
      'GET /api/notifications': () => bell([notification(7, { url: '//evil.test' })], 1),
      'POST /api/notifications/7/read': () => ({ body: { url: 'https://evil.test' } }),
    });
    expect(wrapper.get('[data-notification="7"]').attributes('href')).toBe('/dashboard');
    await click(wrapper, '[data-notification="7"]');
    expect(router.currentRoute.value.path).toBe('/dashboard');
  });

  it('FR-NOT-1 marks everything read, and says when that fails', async () => {
    let unread = 3;
    let fail = true;
    const { wrapper } = await open('/alur-layanan', ACTORS.pegawai_pusat, {
      'GET /api/notifications': () => bell([notification(1, { read: unread === 0 })], unread),
      'POST /api/notifications/read-all': () => {
        if (fail) return { status: 500, body: { message: 'Rusak' } };
        unread = 0;
        return { body: { message: 'ok' } };
      },
    });
    await click(wrapper, '[data-action="baca-semua"]');
    expect(wrapper.get('.notif-error').text()).toBe('Rusak');
    fail = false;
    await click(wrapper, '[data-action="baca-semua"]');
    expect(wrapper.find('.notif-error').exists()).toBe(false);
    expect(wrapper.find('[data-action="baca-semua"]').exists()).toBe(false);
    expect(wrapper.find('.is-unread').exists()).toBe(false);
  });
});

describe('FR-DASH-3 pegawai dashboard', () => {
  const usulan: PegawaiDashboardData['usulan'] = {
    statusKey: 'disetujui',
    statusLabel: 'Disetujui (MS)',
    hasilVerifikasi: 'ms',
    jenisUsulan: 'Inpassing',
    catatan: 'Lengkap',
    progress: 25,
    stages: [
      { key: 'verifikasi', label: 'Verifikasi (Perbaikan)', desc: '', state: 'done' },
      { key: 'disetujui', label: 'Disetujui (MS/TMS)', desc: '', state: 'active' },
    ],
  };
  const data = (part: Partial<PegawaiDashboardData> = {}): PegawaiDashboardData => ({
    type: 'pegawai',
    usulan,
    notifications: [],
    ...part,
  });

  it('FR-DASH-3 shows tracker, summary, notifications, hero figures and five services', async () => {
    const { wrapper, router } = await dashboard(
      ACTORS.pegawai_pusat,
      data({ notifications: [notification(4)] }),
      { 'POST /api/notifications/4/read': () => ({ body: { url: '/pelacakan-status' } }) },
    );
    expect(wrapper.get('main').classes()).toContain('page-content--flush');
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('25');
    expect(wrapper.get('[data-stage="disetujui"]').attributes('data-state')).toBe('active');
    const summary = wrapper.get('[data-section="ringkasan-status"]').text();
    for (const text of ['Disetujui (MS)', 'MS', 'Inpassing', 'Catatan: Lengkap']) {
      expect(summary).toContain(text);
    }
    expect(wrapper.findAll('.hero-stat-number').map((n) => n.text())).toEqual([
      '500+',
      '33',
      '5',
      '2026',
    ]);
    expect(wrapper.findAll('[data-service]')).toHaveLength(5);

    await click(wrapper, '[data-section="notifikasi-terbaru"] [data-notification="4"]');
    expect(router.currentRoute.value.path).toBe('/pelacakan-status');
  });

  it('FR-DASH-3 offers "Ajukan usulan" and "Form Usulan" only to who may submit', async () => {
    const pusat = await dashboard(ACTORS.pegawai_pusat, data({ usulan: null }));
    const empty = pusat.wrapper.get('[data-section="belum-ada-usulan"]');
    expect(empty.get('a').attributes('href')).toBe('/pengajuan');
    expect(pusat.wrapper.text()).toContain('Belum ada notifikasi.');
    pusat.wrapper.unmount();

    for (const actor of ['pegawai_daerah', 'pegawai_tanpa_satker'] as const) {
      const { wrapper } = await dashboard(ACTORS[actor], data({ usulan: null }));
      const state = wrapper.get('[data-section="belum-ada-usulan"]');
      expect(state.text()).toContain('Usulan Anda diajukan oleh Admin Satuan Kerja.');
      expect(state.find('a').exists()).toBe(false);
      expect(wrapper.find('[data-service="pengajuan"]').exists()).toBe(false);
      wrapper.unmount();
    }
  });

  it('shows an error with a retry', async () => {
    let fail = true;
    const { wrapper } = await open('/dashboard', ACTORS.pegawai_pusat, {
      'GET /api/dashboard': () =>
        fail ? { status: 500, body: { message: 'Rusak' } } : { body: data() },
    });
    expect(wrapper.get('.alert--error').text()).toContain('Rusak');
    fail = false;
    await click(wrapper, '[data-action="retry"]');
    expect(wrapper.find('[data-section="dashboard-pegawai"]').exists()).toBe(true);
  });
});

describe('Admin Satker dashboard', () => {
  const data = (part: Partial<SatkerDashboardData> = {}): SatkerDashboardData => ({
    type: 'admin_satker',
    satkerLabel: 'Provinsi',
    provinsi: 'Jawa Barat',
    total: 3,
    draf: 1,
    perStatus: [
      { key: 'verifikasi', label: 'Verifikasi', value: 2 },
      { key: 'perbaikan', label: 'Perbaikan', value: 1 },
    ],
    dalamProses: [
      { key: null, label: 'Draf' },
      { key: 'perbaikan' as const, label: 'Perbaikan' },
      { key: 'verifikasi' as const, label: 'Verifikasi' },
    ].map(({ key, label }, i) => ({
      id: i + 1,
      namaLengkap: `Pegawai ${i + 1}`,
      nip: '123',
      jenisUsulan: 'Inpassing',
      statusKey: key,
      statusLabel: label,
    })),
    notifications: [],
    ...part,
  });

  it('FR-SATKER-5, FR-SATKER-15 shows scope, counts, chart and the way to each proposal', async () => {
    const { wrapper } = await dashboard(ACTORS.admin_satker, data());
    expect(wrapper.get('main').classes()).not.toContain('page-content--flush');
    expect(wrapper.get('.page-header-desc').text()).toContain(
      'Cakupan: Provinsi - Provinsi Jawa Barat. Ringkasan ini hanya berisi usulan yang Anda ajukan.',
    );
    const count = (stat: string) => wrapper.get(`[data-stat="${stat}"] .stat-count`).text();
    expect(['total', 'verifikasi', 'perbaikan', 'draf'].map(count)).toEqual(['3', '2', '1', '1']);

    const bar = wrapper.get('[data-chart="satker-per-status"] [data-bar="perbaikan"]');
    expect(bar.get('.dash-bar-value').text()).toBe('1');
    expect(bar.get('.dash-bar-fill').attributes('style')).toContain('width: 50%');

    const links = wrapper.findAll('[data-section="usulan-dalam-proses"] tbody a');
    expect(links.map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['Lengkapi draf', '/satker/pengajuan/1'],
      ['Perbaiki', '/satker/pengajuan/2'],
      ['Lihat status', '/satker/pelacakan/3'],
    ]);
    expect(wrapper.find('[data-section="provinsi-kosong"]').exists()).toBe(false);
  });

  it('FR-SATKER-5 warns when the province is empty', async () => {
    const { wrapper } = await dashboard(
      ACTORS.admin_satker,
      data({ provinsi: null, dalamProses: [] }),
    );
    expect(wrapper.get('[data-section="provinsi-kosong"]').text()).toContain(
      'Provinsi akun Anda belum diisi.',
    );
    expect(wrapper.text()).toContain('Belum ada usulan yang Anda ajukan.');
  });
});

describe('Staff dashboard', () => {
  const bars = [{ key: 'verifikasi', label: 'Verifikasi', value: 2 }];
  const data = (part: Partial<StaffDashboardData> = {}): StaffDashboardData => ({
    type: 'staf',
    charts: { status: bars, jenis: bars, bulan: bars },
    usulan: {
      data: [
        {
          id: 5,
          statusKey: 'perbaikan',
          statusLabel: 'Perbaikan',
          hasilVerifikasi: 'tms',
          catatan: 'Perbaiki SKP',
          namaLengkap: 'Budi',
          nip: '123',
          email: 'budi@example.test',
          satuanKerja: 'BPS RI',
          jabatanFungsional: 'Statistisi',
          jenisUsulan: 'Inpassing',
          nomorSurat: '001/TEST',
          halSurat: 'Uji',
          submittedAt: '2026-12-02T20:00:00.000Z',
          diajukanOleh: 'Admin Jabar (Admin Satuan Kerja Provinsi)',
          hasSurat: false,
          hasSertifikat: false,
          hasilUkom: null,
        },
      ],
      meta: { page: 2, perPage: 15, total: 31 },
    },
    superAdmin: null,
    ...part,
  });

  it('FR-DASH-4 shows charts, link cards and the paged table with "Diajukan oleh"', async () => {
    const { wrapper, calls } = await dashboard(ACTORS.tim_jf, data());
    expect(wrapper.findAll('[data-chart]').map((chart) => chart.attributes('data-chart'))).toEqual([
      'per-status',
      'per-jenis',
      'per-bulan',
    ]);
    expect(wrapper.findAll('.link-card')).toHaveLength(3);
    expect(wrapper.findAll('.link-item-row')).toHaveLength(18);
    for (const link of wrapper.findAll('main a[target="_blank"]')) {
      expect(link.attributes('rel')).toBe('noopener noreferrer');
    }
    expect(wrapper.get('.akses-cepat a').text()).toContain('RESPONSE');

    const row = wrapper.get('[data-usulan="5"]');
    for (const text of [
      '16',
      'Diajukan oleh: Admin Jabar (Admin Satuan Kerja Provinsi)',
      'Diajukan: 03 Des 2026 03:00',
      'Hasil verifikasi: TMS',
      'Catatan: Perbaiki SKP',
    ]) {
      expect(row.text()).toContain(text);
    }
    expect(row.findAll('a').map((link) => link.attributes('href'))).toEqual([
      '/verifikasi/5',
      '/monitoring?q=123',
    ]);
    expect(wrapper.get('.group-count').text()).toBe('Total: 31 Pengajuan');

    await click(wrapper, '[rel="next"]');
    expect(calls('GET')).toContain('/api/dashboard?page=3');
    expect(wrapper.find('[data-section="sso-sync-card"]').exists()).toBe(false);
  });

  const usersPerRole = [{ key: 'pegawai', label: 'Pegawai', value: 6 }];
  const ssoSync = {
    startedAt: '2026-11-20T02:00:00.000Z',
    finishedAt: null,
    createdCount: 4,
    updatedCount: 7,
    failedCount: 2,
    error: 'Timeout NIP 123',
  };

  it('FR-DASH-5 shows the last SSO sync and the users per role to a Super Admin', async () => {
    const { wrapper } = await dashboard(
      ACTORS.super_admin,
      data({ superAdmin: { ssoSync, usersPerRole } }),
    );
    const sso = (key: string) => wrapper.get(`[data-sso="${key}"]`).text();
    expect(['started', 'finished', 'created', 'updated', 'failed', 'error'].map(sso)).toEqual([
      '20 Nov 2026 09:00',
      'Belum selesai',
      '4',
      '7',
      '2',
      'Error: Timeout NIP 123',
    ]);
    expect(wrapper.get('[data-chart="user-per-role"] .dash-bar-value').text()).toBe('6');
  });

  it('FR-DASH-5 runs the sync only after the confirmation, then opens its page', async () => {
    let answer: FakeResponse = { status: 404, body: { message: 'Halaman tidak ditemukan.' } };
    const { wrapper, router, calls } = await dashboard(
      ACTORS.super_admin,
      data({ superAdmin: { ssoSync: null, usersPerRole } }),
      { 'POST /api/admin/sso-sync': () => answer },
    );
    expect(wrapper.get('[data-sso="empty"]').text()).toBe('Belum pernah sinkronisasi.');

    await click(wrapper, '[data-action="sinkronkan"]');
    expect(wrapper.get('dialog').text()).toContain('Jalankan sinkronisasi data SSO sekarang?');
    expect(calls('POST')).toEqual([]);
    await click(wrapper, '[data-action="sinkronkan-ya"]');
    expect(wrapper.get('[data-section="sync-error"]').text()).toBe('Sinkronisasi belum tersedia.');

    answer = { body: { message: 'Sinkronisasi selesai' } };
    await click(wrapper, '[data-action="sinkronkan"]');
    await click(wrapper, '[data-action="sinkronkan-ya"]');
    expect(calls('POST')).toHaveLength(2);
    expect(router.currentRoute.value.name).toBe('admin.sso-sync');
    expect(wrapper.text()).toContain('Sinkronisasi selesai');
  });
});

describe('Alur Layanan', () => {
  it.each([
    ['pegawai_daerah', '/pelacakan-status'],
    ['admin_satker', '/satker/pelacakan'],
    ['tim_jf', undefined],
    ['super_admin', undefined],
  ] as const)('PRD 5.2 shows %s the six steps and the way to %s', async (actor, href) => {
    const { wrapper } = await open('/alur-layanan', ACTORS[actor]);
    expect(wrapper.findAll('.step-card-title').map((title) => title.text())).toEqual([
      'Verifikasi',
      'Akses Surat Usulan Ukom',
      'Pengelola',
      'Uji Kompetensi (Ukom)',
      'Dibagi ke Instansi Pembina',
      'Pengumuman',
    ]);
    const card = wrapper.find('.progress-cta-card');
    expect(card.exists() ? card.attributes('href') : undefined).toBe(href);
  });
});
