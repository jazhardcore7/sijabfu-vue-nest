import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  LaporanReviewDetailData,
  LaporanReviewItem,
  LaporanReviewListData,
} from '../api/laporan-angka-kredit';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const item = (id: number, part: Partial<LaporanReviewItem> = {}): LaporanReviewItem => ({
  id,
  tahun: 2026,
  nama: `Pegawai ${id}`,
  nip: `19900101201501100${id}`,
  satker: 'BPS RI Pusat',
  angkaKredit: 62.5,
  status: 'terkirim',
  statusLabel: 'Menunggu Review',
  submittedAt: '2026-11-20T03:30:00.000Z',
  reviewedAt: null,
  ...part,
});

const list = (part: Partial<LaporanReviewListData> = {}): LaporanReviewListData => ({
  data: [item(1), item(2, { status: 'perbaikan', statusLabel: 'Perlu Perbaikan' })],
  meta: { page: 1, perPage: 15, total: 31 },
  filters: {
    tahun: [
      { value: '2026', label: '2026' },
      { value: '2025', label: '2025' },
    ],
    status: [
      { value: 'terkirim', label: 'Menunggu Review' },
      { value: 'diterima', label: 'Diterima' },
      { value: 'perbaikan', label: 'Perlu Perbaikan' },
    ],
    satker: [{ value: 'pusat', label: 'Pusat' }],
    provinsi: [{ value: '32', label: '32 Jawa Barat' }],
  },
  ...part,
});

const detail = (part: Partial<LaporanReviewDetailData> = {}): LaporanReviewDetailData => ({
  ...item(7),
  jabatan: 'Statistisi Ahli Muda',
  unitKerja: 'Direktorat Neraca Produksi - BPS RI',
  catatan: 'Laporan PAK 2026',
  buktiName: 'pak-2026.pdf',
  buktiSize: 20480,
  reviewCatatan: null,
  reviewedBy: null,
  canReview: true,
  ...part,
});

async function open(
  path: string,
  user: AuthUser,
  handlers: Record<string, (init?: RequestInit) => FakeResponse> = {},
) {
  const fetchMock = fakeApi(() => user, handlers);
  const calls = (method: string) =>
    fetchMock.mock.calls
      .filter(([, init]) => (init?.method ?? 'GET') === method)
      .map(([url, init]) => ({ url, body: init?.body }));
  return { ...(await openApp(path)), calls };
}

describe('Pelaporan Angka Kredit for Tim JF', () => {
  it('lists the reports with year, status, satker and province filters and 15 per page', async () => {
    const { wrapper, router, calls } = await open('/laporan-angka-kredit', ACTORS.tim_jf, {
      'GET /api/laporan-angka-kredit': () => ({ body: list() }),
    });
    expect(wrapper.get('[data-menu-route="laporan-ak.index"]').classes()).toContain('active');
    expect(wrapper.get('.group-count').text()).toBe('31 laporan');
    const first = wrapper.get('[data-laporan="1"]');
    expect(first.text()).toContain('Pegawai 1');
    expect(first.text()).toContain('Menunggu Review');
    expect(first.get('a').attributes('href')).toBe('/laporan-angka-kredit/1');
    expect(first.get('a').text()).toBe('Review');
    expect(wrapper.get('[data-laporan="2"] a').text()).toBe('Lihat');
    expect(wrapper.text()).toContain('Menampilkan 1–15 dari 31 laporan');

    await wrapper.get('#lak-tahun').setValue('2025');
    await wrapper.get('#lak-status').setValue('perbaikan');
    await wrapper.get('#lak-provinsi').setValue('32');
    await wrapper.get('#lak-q').setValue('Rina');
    await wrapper.get('form.filter-bar').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({
      q: 'Rina',
      tahun: '2025',
      status: 'perbaikan',
      provinsi: '32',
    });
    expect(calls('GET').map((c) => c.url)).toContain(
      '/api/laporan-angka-kredit?q=Rina&tahun=2025&status=perbaikan&provinsi=32',
    );
  });

  it('shows the detail with the proof, and needs a note for Perlu Perbaikan', async () => {
    let reviewed = false;
    const { wrapper, calls } = await open('/laporan-angka-kredit/7', ACTORS.tim_jf, {
      'GET /api/laporan-angka-kredit/7': () => ({
        body: reviewed
          ? detail({
              status: 'perbaikan',
              statusLabel: 'Perlu Perbaikan',
              canReview: false,
              reviewCatatan: 'Bukti buram',
              reviewedBy: 'Reviewer JF',
              reviewedAt: '2026-12-08T03:00:00.000Z',
            })
          : detail(),
      }),
      'POST /api/laporan-angka-kredit/7/review': (init) => {
        const body = JSON.parse(String(init?.body)) as { hasil: string; catatan: string };
        if (!body.catatan) {
          return {
            status: 422,
            body: {
              message: 'Catatan wajib diisi untuk laporan yang perlu perbaikan.',
              errors: { catatan: ['Catatan wajib diisi untuk laporan yang perlu perbaikan.'] },
            },
          };
        }
        reviewed = true;
        return {
          body: { message: 'Laporan angka kredit tahun 2026 dikembalikan untuk perbaikan.' },
        };
      },
    });
    expect(wrapper.get('[data-angka-kredit]').text()).toBe('62,5');
    expect(wrapper.get('[data-section="catatan-pegawai"]').text()).toBe('Laporan PAK 2026');
    expect(wrapper.get('[data-action="preview-bukti"]').attributes('href')).toBe(
      '/api/laporan-angka-kredit/7/bukti?mode=preview',
    );
    expect(wrapper.get('[data-action="unduh-bukti"]').attributes('href')).toBe(
      '/api/laporan-angka-kredit/7/bukti?mode=download',
    );

    await wrapper.get('input[value="perbaikan"]').setValue(true);
    expect(wrapper.get('label[for="lak-catatan"]').text()).toContain('Catatan untuk pegawai');
    await wrapper.get('[data-form="review"]').trigger('submit');
    await flushPromises();
    expect(wrapper.get('#lak-catatan-error').text()).toBe(
      'Catatan wajib diisi untuk laporan yang perlu perbaikan.',
    );

    await wrapper.get('#lak-catatan').setValue('Bukti buram');
    await wrapper.get('[data-form="review"]').trigger('submit');
    await flushPromises();
    expect(calls('POST').map((c) => JSON.parse(String(c.body)) as object)).toEqual([
      { hasil: 'perbaikan', catatan: '' },
      { hasil: 'perbaikan', catatan: 'Bukti buram' },
    ]);
    expect(wrapper.get('[data-section="review-notice"]').text()).toBe(
      'Laporan angka kredit tahun 2026 dikembalikan untuk perbaikan.',
    );
    expect(wrapper.find('[data-form="review"]').exists()).toBe(false);
    const hasil = wrapper.get('[data-section="hasil-review"]').text();
    expect(hasil).toContain('Reviewer JF');
    expect(hasil).toContain('Bukti buram');
  });

  it('accepts a report', async () => {
    const { wrapper, calls } = await open('/laporan-angka-kredit/7', ACTORS.super_admin, {
      'GET /api/laporan-angka-kredit/7': () => ({ body: detail() }),
      'POST /api/laporan-angka-kredit/7/review': () => ({
        body: { message: 'Laporan angka kredit tahun 2026 diterima.' },
      }),
    });
    await wrapper.get('[data-form="review"]').trigger('submit');
    await flushPromises();
    expect(JSON.parse(String(calls('POST')[0].body))).toEqual({ hasil: 'diterima', catatan: '' });
  });

  it('is not a page of pegawai or Admin Satker', async () => {
    for (const actor of ['pegawai_pusat', 'admin_satker'] as const) {
      const { wrapper, router } = await open('/laporan-angka-kredit', ACTORS[actor]);
      expect(router.currentRoute.value.name).toBe('forbidden');
      wrapper.unmount();
    }
  });
});

describe('Pelaporan Angka Kredit for Admin Provinsi (read-only)', () => {
  const provinsi = { tahun: list().filters.tahun, status: list().filters.status };

  it('lists the reports of the province without satker and province filters', async () => {
    const { wrapper, calls } = await open(
      '/satker/angka-kredit?status=terkirim',
      ACTORS.admin_satker,
      {
        'GET /api/satker/angka-kredit': () => ({ body: list({ filters: provinsi }) }),
      },
    );
    expect(wrapper.get('[data-menu-route="satker.angka-kredit.index"]').classes()).toContain(
      'active',
    );
    expect(calls('GET').map((c) => c.url)).toContain('/api/satker/angka-kredit?status=terkirim');
    expect(wrapper.text()).toContain('pegawai di provinsi Anda');
    expect(wrapper.find('#lak-tahun').exists()).toBe(true);
    expect(wrapper.find('#lak-satker').exists()).toBe(false);
    expect(wrapper.find('#lak-provinsi').exists()).toBe(false);
    // Waiting for Tim JF, but not for this Admin to review
    const link = wrapper.get('[data-laporan="1"] a');
    expect([link.text(), link.attributes('href')]).toEqual(['Lihat', '/satker/angka-kredit/1']);
  });

  it('shows a report with its proof and no review form', async () => {
    const { wrapper } = await open('/satker/angka-kredit/7', ACTORS.admin_satker, {
      'GET /api/satker/angka-kredit/7': () => ({ body: detail({ canReview: false }) }),
    });
    expect(wrapper.get('[data-angka-kredit]').text()).toBe('62,5');
    expect(wrapper.find('[data-form="review"]').exists()).toBe(false);
    expect(wrapper.get('[data-action="preview-bukti"]').attributes('href')).toBe(
      '/api/satker/angka-kredit/7/bukti?mode=preview',
    );
    expect(wrapper.get('.lak-back').attributes('href')).toBe('/satker/angka-kredit');
  });

  it('is not a page of Tim JF or pegawai', async () => {
    for (const actor of ['tim_jf', 'pegawai_daerah'] as const) {
      const { wrapper, router } = await open('/satker/angka-kredit', ACTORS[actor]);
      expect(router.currentRoute.value.name).toBe('forbidden');
      wrapper.unmount();
    }
  });
});
