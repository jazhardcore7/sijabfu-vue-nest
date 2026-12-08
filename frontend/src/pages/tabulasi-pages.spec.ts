import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TabulasiData } from '../api/tabulasi';
import { ACTORS, fakeApi, openApp } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const counts = (selesai: number) => ({
  verifikasi: 1,
  perbaikan: 0,
  disetujui: 0,
  ditetapkan: 0,
  selesai,
});

const data = (part: Partial<TabulasiData> = {}): TabulasiData => ({
  jf: null,
  tahun: null,
  options: { jf: ['Pranata Komputer', 'Statistisi'], tahun: [2026, 2025] },
  statuses: [
    { key: 'verifikasi', label: 'Verifikasi' },
    { key: 'perbaikan', label: 'Perbaikan' },
    { key: 'disetujui', label: 'Disetujui (MS)' },
    { key: 'ditetapkan', label: 'Ditetapkan' },
    { key: 'selesai', label: 'Selesai' },
  ],
  groups: [
    {
      key: 'pusat',
      label: 'Pusat',
      rows: [
        { key: 'pusat', satker: 'BPS RI Pusat', counts: counts(3), total: 4, persenSelesai: 75 },
      ],
    },
    {
      key: '32',
      label: '32 Jawa Barat',
      rows: [
        {
          key: '3200',
          satker: 'BPS Provinsi Jawa Barat',
          counts: counts(1),
          total: 2,
          persenSelesai: 50,
        },
        { key: '3273', satker: 'BPS Kota Bandung', counts: counts(0), total: 1, persenSelesai: 0 },
      ],
    },
  ],
  total: { counts: { ...counts(4), verifikasi: 3 }, total: 7, persenSelesai: 57 },
  ...part,
});

describe('Tabulasi', () => {
  it('shows the satkers per province with a total row, and filters in the address', async () => {
    let current = data();
    const fetchMock = fakeApi(() => ACTORS.tim_jf, {
      'GET /api/tabulasi': () => ({ body: current }),
    });
    const { wrapper, router } = await openApp('/tabulasi');
    expect(wrapper.get('[data-menu-route="tabulasi"]').classes()).toContain('active');
    expect(wrapper.findAll('thead th').map((th) => th.text())).toEqual([
      'Satuan Kerja',
      'Verifikasi',
      'Perbaikan',
      'Disetujui (MS)',
      'Ditetapkan',
      'Selesai',
      'Total',
      '% Selesai',
    ]);
    expect(wrapper.findAll('.tab-group').map((row) => row.text())).toEqual([
      'Pusat',
      '32 Jawa Barat',
    ]);
    expect(
      wrapper
        .get('[data-satker="3200"]')
        .findAll('th, td')
        .map((cell) => cell.text()),
    ).toEqual(['BPS Provinsi Jawa Barat', '1', '0', '0', '0', '1', '2', '50%']);
    expect(
      wrapper
        .get('[data-row="total"]')
        .findAll('th, td')
        .map((cell) => cell.text()),
    ).toEqual(['Total', '3', '0', '0', '0', '4', '7', '57%']);
    expect(wrapper.get('[data-action="ekspor"]').attributes('href')).toBe('/api/tabulasi/ekspor');

    current = data({ jf: 'Statistisi', tahun: 2025 });
    await wrapper.get('#tab-jf').setValue('Statistisi');
    await wrapper.get('#tab-tahun').setValue('2025');
    await wrapper.get('[data-form="tabulasi-filter"]').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ jf: 'Statistisi', tahun: '2025' });
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      '/api/tabulasi?jf=Statistisi&tahun=2025',
    );
    // The file follows the filters in use
    expect(wrapper.get('[data-action="ekspor"]').attributes('href')).toBe(
      '/api/tabulasi/ekspor?jf=Statistisi&tahun=2025',
    );
    expect(wrapper.find('[data-action="reset"]').exists()).toBe(true);
  });

  it('has an empty state', async () => {
    fakeApi(() => ACTORS.super_admin, {
      'GET /api/tabulasi': () => ({
        body: data({ groups: [], total: { counts: counts(0), total: 0, persenSelesai: 0 } }),
      }),
    });
    const { wrapper } = await openApp('/tabulasi?jf=Dokter');
    expect(wrapper.text()).toContain('Belum ada usulan yang sesuai filter.');
    expect(wrapper.find('table').exists()).toBe(false);
  });

  it('is not a page of pegawai or Admin Satker', async () => {
    for (const actor of ['pegawai_pusat', 'admin_satker'] as const) {
      fakeApi(() => ACTORS[actor]);
      const { wrapper, router } = await openApp('/tabulasi');
      expect(router.currentRoute.value.name).toBe('forbidden');
      wrapper.unmount();
    }
  });
});
