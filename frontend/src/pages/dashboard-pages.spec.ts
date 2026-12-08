import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  DashboardData,
  PegawaiDashboardData,
  SatkerDashboardData,
  StaffDashboardData,
  TimJfDashboardData,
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
    statusKey: 'verifikasi',
    statusLabel: 'Verifikasi',
    hasilVerifikasi: 'tms',
    jenisUsulan: 'Uji Kompetensi Kenaikan Jenjang',
    catatan: null,
    progress: 0,
    diajukanSendiri: true,
    stages: [
      { key: 'verifikasi', label: 'Verifikasi (Perbaikan)', desc: '', state: 'active' },
      { key: 'disetujui', label: 'Disetujui (MS/TMS)', desc: '', state: 'pending' },
      { key: 'ditetapkan', label: 'Ditetapkan', desc: '', state: 'pending' },
      { key: 'selesai', label: 'Selesai', desc: '', state: 'pending' },
    ],
  };
  const data = (part: Partial<PegawaiDashboardData> = {}): PegawaiDashboardData => ({
    type: 'pegawai',
    identitas: { jabatan: 'Statistisi Ahli Pertama', unitKerja: 'BPS RI Pusat' },
    usulan,
    aktivitas: [
      {
        id: 3,
        judul: 'Usulan dikirim ulang setelah perbaikan',
        catatan: null,
        createdAt: '2026-12-02T01:45:00.000Z',
      },
      {
        id: 2,
        judul: 'Berkas perlu perbaikan (TMS)',
        catatan: 'SKP belum ditandatangani',
        createdAt: '2026-12-01T07:20:00.000Z',
      },
    ],
    angkaKredit: { nilai: 62.5, syncedAt: '2026-12-02T00:00:00.000Z' },
    laporan: { tahun: 2026, terkirim: false },
    ...part,
  });

  it('FR-DASH-3 shows greeting, position, angka kredit, activity and the report banner', async () => {
    const { wrapper, router } = await dashboard(ACTORS.pegawai_pusat, data());
    expect(wrapper.get('main').classes()).toContain('page-content--flush');
    expect(wrapper.get('.pd-head').text()).toContain('Nama Panjang Sekali');
    expect(wrapper.get('[data-section="identitas"]').text()).toBe(
      'Statistisi Ahli Pertama · BPS RI Pusat',
    );

    const posisi = wrapper.get('[data-section="posisi-usulan"]');
    expect(posisi.text()).toContain('Uji Kompetensi Kenaikan Jenjang');
    expect(posisi.get('.status-badge').text()).toBe('Sedang: Verifikasi');
    expect(posisi.findAll('.pd-step-label').map((l) => l.text())).toEqual([
      'Verifikasi',
      'Disetujui',
      'Ditetapkan',
      'Selesai',
    ]);
    expect(posisi.get('[data-stage="verifikasi"]').attributes('data-state')).toBe('active');
    expect(posisi.get('[data-section="langkah-berikutnya"]').text()).toBe(
      'Langkah berikutnya: Berkas sedang diverifikasi oleh Tim Pembinaan JF.',
    );

    const ak = wrapper.get('[data-section="angka-kredit"]');
    expect(ak.get('[data-angka-kredit]').text()).toBe('62,5');
    expect(ak.text()).toContain('Sinkron dari Harmonis');
    expect(ak.text()).toContain('Terakhir diperbarui: 2 Des 2026');

    const aktivitas = wrapper.findAll('.pd-tl-item');
    expect(aktivitas.map((item) => item.get('.pd-tl-title').text())).toEqual([
      'Usulan dikirim ulang setelah perbaikan',
      'Berkas perlu perbaikan (TMS)',
    ]);
    expect(aktivitas[0].get('time').text()).toBe('2 Des 2026 · 08:45');
    expect(aktivitas[1].text()).toContain('Catatan: SKP belum ditandatangani');

    const banner = wrapper.get('[data-section="banner-laporan"]');
    expect(banner.text()).toContain('Laporan angka kredit tahun 2026 belum dikirim.');
    await click(wrapper, '[data-section="banner-laporan"] a');
    expect(router.currentRoute.value.name).toBe('angka-kredit');
  });

  it('FR-DASH-3 links to the details, and hides the banner once the report is sent', async () => {
    const { wrapper, router } = await dashboard(
      ACTORS.pegawai_pusat,
      data({ laporan: { tahun: 2026, terkirim: true }, aktivitas: [], angkaKredit: null }),
    );
    expect(wrapper.find('[data-section="banner-laporan"]').exists()).toBe(false);
    expect(wrapper.get('[data-section="aktivitas-terakhir"]').text()).toContain(
      'Belum ada aktivitas usulan.',
    );
    expect(wrapper.get('[data-section="angka-kredit"]').text()).toContain(
      'Belum disinkronkan dari Harmonis.',
    );
    await click(wrapper, '[data-section="posisi-usulan"] .pd-link');
    expect(router.currentRoute.value.name).toBe('pelacakan-status');
  });

  it('FR-DASH-3 shows perbaikan as a condition of the Verifikasi stage', async () => {
    const perbaikan = (diajukanSendiri: boolean) =>
      data({
        usulan: {
          ...usulan!,
          statusKey: 'perbaikan',
          statusLabel: 'Perbaikan',
          catatan: 'SKP belum ditandatangani',
          diajukanSendiri,
          stages: usulan!.stages.map((stage, i) =>
            i === 0 ? { ...stage, state: 'perbaikan' } : stage,
          ),
        },
      });
    const pusat = await dashboard(ACTORS.pegawai_pusat, perbaikan(true));
    const step = pusat.wrapper.get('[data-stage="verifikasi"]');
    expect(step.attributes('data-state')).toBe('perbaikan');
    expect(step.text()).toContain('Perlu perbaikan');
    expect(pusat.wrapper.get('.status-badge').text()).toBe('Sedang: Perbaikan');
    expect(pusat.wrapper.get('[data-section="catatan"]').text()).toBe(
      'Catatan: SKP belum ditandatangani',
    );
    expect(pusat.wrapper.get('[data-section="langkah-berikutnya"]').text()).toContain(
      'lalu kirim ulang usulan.',
    );
    pusat.wrapper.unmount();

    const daerah = await dashboard(ACTORS.pegawai_daerah, perbaikan(false));
    expect(daerah.wrapper.get('[data-section="langkah-berikutnya"]').text()).toContain(
      'Admin Satuan Kerja akan memperbaiki berkas',
    );
  });

  it('FR-SATKER-6 offers "Ajukan Usulan" to Pegawai Pusat only', async () => {
    const pusat = await dashboard(ACTORS.pegawai_pusat, data({ usulan: null }));
    expect(pusat.wrapper.get('[data-action="ajukan-usulan"]').attributes('href')).toBe(
      '/pengajuan',
    );
    const empty = pusat.wrapper.get('[data-section="belum-ada-usulan"]');
    expect(empty.attributes('data-kind')).toBe('pusat');
    expect(empty.get('a').attributes('href')).toBe('/pengajuan');
    pusat.wrapper.unmount();

    for (const actor of ['pegawai_daerah', 'pegawai_tanpa_satker'] as const) {
      for (const part of [{ usulan: null }, {}]) {
        const { wrapper } = await dashboard(ACTORS[actor], data(part));
        expect(wrapper.find('[data-action="ajukan-usulan"]').exists()).toBe(false);
        expect(wrapper.find('a[href="/pengajuan"]').exists()).toBe(false);
        expect(wrapper.find('[data-menu-route="pengajuan"]').exists()).toBe(false);
        expect(wrapper.find('[data-action="lacak"]').exists()).toBe(true);
        if (part.usulan === null) {
          const state = wrapper.get('[data-section="belum-ada-usulan"]');
          expect(state.attributes('data-kind')).toBe('daerah');
          expect(state.text()).toContain('Usulan Anda diajukan oleh Admin Satuan Kerja.');
        }
        wrapper.unmount();
      }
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

describe('Admin Provinsi dashboard (stage 2B)', () => {
  const data = (part: Partial<SatkerDashboardData> = {}): SatkerDashboardData => ({
    type: 'admin_satker',
    provinsi: { kode: '32', nama: 'Jawa Barat' },
    unitKerja: 'BPS Provinsi Jawa Barat',
    jf: null,
    jfOptions: ['Pranata Komputer', 'Statistisi'],
    ringkasan: {
      total: 25,
      selesai: 18,
      persenSelesai: 72,
      perStatus: [
        { key: 'verifikasi', label: 'Verifikasi', value: 3 },
        { key: 'perbaikan', label: 'Perbaikan', value: 1 },
        { key: 'disetujui', label: 'Disetujui (MS)', value: 2 },
        { key: 'ditetapkan', label: 'Ditetapkan', value: 1 },
        { key: 'selesai', label: 'Selesai', value: 18 },
      ],
    },
    antrean: {
      total: 6,
      items: [
        {
          jenis: 'angka_kredit',
          id: 4,
          nama: 'Rina',
          satker: 'BPS Kota Bandung',
          label: 'Angka Kredit',
          sejak: '2026-11-30T03:00:00.000Z',
          hari: 8,
          bisaDibuka: true,
        },
        {
          jenis: 'usulan',
          id: 7,
          nama: 'Dedi',
          satker: 'BPS Kab. Bogor',
          label: 'Usulan UKOM',
          sejak: '2026-12-05T03:00:00.000Z',
          hari: 3,
          bisaDibuka: true,
        },
        {
          jenis: 'usulan',
          id: 9,
          nama: 'Siti',
          satker: 'BPS Kab. Bekasi',
          label: 'Usulan UKOM',
          sejak: '2026-12-06T03:00:00.000Z',
          hari: 2,
          bisaDibuka: false,
        },
        {
          jenis: 'usulan',
          id: 11,
          nama: 'Lestari',
          satker: 'BPS Kota Cirebon',
          label: 'Inpassing',
          sejak: '2026-12-08T01:00:00.000Z',
          hari: 0,
          bisaDibuka: true,
        },
      ],
    },
    tracking: [
      { satker: 'BPS Kota Bandung', selesai: 8, total: 10, persen: 80 },
      { satker: 'BPS Kab. Bogor', selesai: 4, total: 6, persen: 67 },
    ],
    pegawai: {
      total: 9,
      items: [
        {
          id: 21,
          nama: 'Nadia',
          jabatan: 'Statistisi Ahli Pertama',
          status: { key: 'ditetapkan', label: 'Siap UKOM' },
          belumLaporAk: false,
          bisaDiajukan: false,
        },
        {
          id: 22,
          nama: 'Yoga',
          jabatan: 'Pranata Komputer Ahli Muda',
          status: { key: 'verifikasi', label: 'Proses Verifikasi' },
          belumLaporAk: false,
          bisaDiajukan: false,
        },
        {
          id: 23,
          nama: 'Fitri',
          jabatan: 'Arsiparis Terampil',
          status: { key: 'belum', label: 'Belum mengusulkan' },
          belumLaporAk: true,
          bisaDiajukan: true,
        },
      ],
    },
    ...part,
  });

  it('FR-SATKER-5, FR-SATKER-15 shows the province: summary, queue, tracking and pegawai', async () => {
    const { wrapper } = await dashboard(ACTORS.admin_satker, data());
    expect(wrapper.get('main').classes()).toContain('page-content--flush');
    expect(wrapper.get('.level-badge').text()).toBe('Admin Provinsi');
    expect(wrapper.get('[data-value="wilayah"]').text()).toBe('BPS Provinsi Jawa Barat');
    expect(wrapper.get('[data-value="filter-note"]').text()).toBe(
      'Seluruh data di bawah mengikuti JF yang dipilih.',
    );
    const ringkasan = wrapper.get('[data-section="ringkasan"]');
    expect(ringkasan.get('.tj-donut-text').text()).toBe('72%');
    expect(ringkasan.text()).toContain('18 dari 25 usulan');

    const antrean = wrapper.get('[data-section="antrean"]');
    expect(antrean.get('h2').text()).toBe('Antrean Verifikasi');
    expect(antrean.get('[data-value="antrean-total"]').text()).toBe('6 berkas menunggu verifikasi');
    const row = (key: string) => wrapper.get(`[data-antrean="${key}"]`);
    expect(
      row('angka_kredit-4')
        .findAll('td')
        .map((td) => td.text()),
    ).toEqual(['Rina', 'BPS Kota Bandung', 'Angka Kredit', 'Menunggu 8 hari', 'Lihat']);
    expect(row('angka_kredit-4').find('.sa-lama').exists()).toBe(true);
    expect(row('angka_kredit-4').get('a').attributes('href')).toBe('/satker/angka-kredit/4');
    expect(row('usulan-7').get('a').attributes('href')).toBe('/satker/pelacakan/7');
    expect(row('usulan-7').text()).toContain('3 hari');
    expect(row('usulan-7').find('.sa-lama').exists()).toBe(false);
    // Submitted by another Admin: not opened here
    expect(row('usulan-9').find('a').exists()).toBe(false);
    expect(row('usulan-9').text()).toContain('Diajukan admin lain');
    expect(row('usulan-11').text()).toContain('Hari ini');

    const tracking = wrapper.get('[data-section="tracking"]');
    expect(tracking.get('h2').text()).toBe('Tracking per Kabupaten/Kota');
    expect(tracking.get('[data-value="tracking-meta"]').text()).toBe('Jawa Barat');
    expect(tracking.text()).toContain('8 dari 10 · 80%');

    const pegawai = wrapper.get('[data-section="pegawai-wilayah"]');
    expect(pegawai.get('h2').text()).toBe('Pegawai di Wilayah');
    expect(
      pegawai.findAll('li').map((li) => li.findAll('.sa-status').map((badge) => badge.text())),
    ).toEqual([['Siap UKOM'], ['Proses Verifikasi'], ['Belum mengusulkan', 'Belum Lapor AK']]);
    expect(pegawai.findAll('[data-action="ajukan"]').map((a) => a.attributes('href'))).toEqual([
      '/satker/pengajuan/baru/23',
    ]);
    expect(pegawai.get('[data-action="semua-pegawai"]').text()).toBe('Lihat semua (9 pegawai)');
    expect(pegawai.get('[data-action="semua-pegawai"]').attributes('href')).toBe(
      '/satker/pengajuan/pilih-pegawai',
    );
    expect(wrapper.find('[data-section="provinsi-kosong"]').exists()).toBe(false);
    expect(wrapper.find('[data-section="tren"]').exists()).toBe(false);
  });

  it('FR-SATKER-5 names the JF and the province when filtered, and keeps it in the address', async () => {
    const { wrapper, router, calls } = await dashboard(
      ACTORS.admin_satker,
      data({ jf: 'Statistisi' }),
    );
    expect(wrapper.get('[data-value="filter-note"]').text()).toBe(
      'Menampilkan data Jabatan Fungsional Statistisi di Provinsi Jawa Barat.',
    );
    expect(wrapper.get('[data-section="antrean"] h2').text()).toBe('Antrean Verifikasi Statistisi');
    expect(wrapper.get('[data-value="antrean-total"]').text()).toBe(
      '6 berkas Statistisi menunggu verifikasi',
    );
    expect(wrapper.get('[data-value="tracking-meta"]').text()).toBe('18 dari 25 · Jawa Barat');
    expect(wrapper.get('[data-section="pegawai-wilayah"] h2').text()).toBe(
      'Pegawai Statistisi di Wilayah',
    );

    await wrapper.get('#tj-jf').setValue('Pranata Komputer');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ jf: 'Pranata Komputer' });
    expect(calls('GET')).toContain('/api/dashboard?jf=Pranata+Komputer');
  });

  it('FR-SATKER-5 warns when the province is empty and says when there are no proposals', async () => {
    const { wrapper } = await dashboard(
      ACTORS.admin_satker,
      data({
        provinsi: null,
        unitKerja: null,
        ringkasan: { total: 0, selesai: 0, persenSelesai: 0, perStatus: [] },
        antrean: { total: 0, items: [] },
        tracking: [],
        pegawai: { total: 0, items: [] },
      }),
    );
    expect(wrapper.get('[data-section="provinsi-kosong"]').text()).toContain(
      'Provinsi akun Anda belum diisi',
    );
    expect(wrapper.get('[data-section="empty-jf"]').text()).toContain(
      'Belum ada usulan di provinsi ini',
    );
    for (const section of ['ringkasan', 'antrean', 'tracking']) {
      expect(wrapper.find(`[data-section="${section}"]`).exists()).toBe(false);
    }
    expect(wrapper.get('[data-section="pegawai-wilayah"]').text()).toContain(
      'Belum ada pegawai di wilayah ini.',
    );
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
    // Super Admin: Tim JF has its own dashboard since stage 2A
    const { wrapper, calls } = await dashboard(ACTORS.super_admin, data());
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
    let answer: FakeResponse = { status: 500, body: { message: 'Rusak' } };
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
    expect(wrapper.get('[data-section="sync-error"]').text()).toBe('Rusak');

    answer = { body: { ok: true, message: 'Sinkronisasi selesai' } };
    await click(wrapper, '[data-action="sinkronkan"]');
    await click(wrapper, '[data-action="sinkronkan-ya"]');
    expect(calls('POST')).toHaveLength(2);
    expect(router.currentRoute.value.name).toBe('admin.sso-sync');
    expect(wrapper.text()).toContain('Sinkronisasi selesai');
  });
});

describe('Tim JF dashboard', () => {
  const MONTHS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const data = (part: Partial<TimJfDashboardData> = {}): TimJfDashboardData => ({
    type: 'tim_jf',
    jf: null,
    jfOptions: ['Pranata Komputer', 'Statistisi'],
    ringkasan: {
      total: 20,
      selesai: 9,
      persenSelesai: 45,
      perStatus: [
        { key: 'verifikasi', label: 'Verifikasi', value: 5 },
        { key: 'perbaikan', label: 'Perbaikan', value: 3 },
        { key: 'disetujui', label: 'Disetujui (MS)', value: 2 },
        { key: 'ditetapkan', label: 'Ditetapkan', value: 1 },
        { key: 'selesai', label: 'Selesai', value: 9 },
      ],
    },
    tracking: [
      { satker: 'BPS RI Pusat', selesai: 4, total: 8, persen: 50 },
      { satker: 'BPS Kota Bandung', selesai: 1, total: 4, persen: 25 },
    ],
    perluPerhatian: {
      total: 8,
      items: [
        {
          id: 9,
          namaLengkap: 'Rudi',
          satker: 'BPS RI Pusat',
          statusKey: 'perbaikan',
          statusLabel: 'Perbaikan',
          sejak: '2026-11-20T03:00:00.000Z',
          hari: 18,
        },
        {
          id: 4,
          namaLengkap: 'Budi',
          satker: 'BPS Kota Bandung',
          statusKey: 'verifikasi',
          statusLabel: 'Verifikasi',
          sejak: '2026-12-01T03:00:00.000Z',
          hari: 7,
        },
      ],
    },
    tren: MONTHS.map((month, i) => ({ label: `${month} 2026`, value: i === 6 ? 9 : i % 3 })),
    pengguna: [
      { key: 'pegawai', label: 'Pegawai', value: 14820 },
      { key: 'admin_satker', label: 'Admin Provinsi', value: 20 },
      { key: 'tim_jf', label: 'Admin JF', value: 20 },
      { key: 'super_admin', label: 'Super Admin', value: 19 },
    ],
    ...part,
  });

  it('shows the greeting, the summary, tracking, attention, trend and users', async () => {
    const { wrapper } = await dashboard(ACTORS.tim_jf, data());
    const head = wrapper.get('.tj-head').text();
    expect(head).toContain('Selamat datang');
    expect(head).toContain('Nama Panjang Sekali');
    expect(head).toContain('Bersama membina, mengembangkan, dan mewujudkan ASN yang profesional.');
    const options = wrapper.findAll('#tj-jf option').map((o) => o.text());
    expect(options).toEqual(['Semua JF', 'Pranata Komputer', 'Statistisi']);
    expect(wrapper.get('[data-section="filter-jf"]').text()).toContain(
      'Seluruh data di bawah mengikuti JF yang dipilih.',
    );

    const ringkasan = wrapper.get('[data-section="ringkasan"]');
    expect(ringkasan.get('.tj-donut-text').text()).toBe('45%');
    expect(ringkasan.text()).toContain('Usulan selesai');
    expect(ringkasan.get('[data-value="selesai"]').text()).toBe('9');
    expect(ringkasan.text()).toContain('9 dari 20 usulan');
    expect(ringkasan.text()).toContain('Total: 20 usulan');
    const legend = ringkasan
      .findAll('.tj-legend li')
      .map((li) => [li.get('.tj-legend-label').text(), li.get('strong').text()]);
    expect(legend).toEqual([
      ['Verifikasi', '5'],
      ['Perbaikan', '3'],
      ['Disetujui (MS)', '2'],
      ['Ditetapkan', '1'],
      ['Selesai', '9'],
    ]);
    expect(ringkasan.findAll('.tj-stack-seg')).toHaveLength(5);

    const tracking = wrapper.findAll('[data-section="tracking"] li').map((li) => li.text());
    expect(tracking[0]).toContain('BPS RI Pusat');
    expect(tracking[0]).toContain('4 dari 8 · 50%');

    const attn = wrapper.get('[data-section="perlu-perhatian"]');
    expect(attn.get('[data-value="tertunda"]').text()).toBe('8 usulan tertunda');
    expect(attn.findAll('li .tj-badge').map((b) => b.text())).toEqual([
      'Perlu perbaikan',
      'Menunggu 7 hari',
    ]);
    expect(attn.findAll('[data-action="buka"]').map((a) => a.attributes('href'))).toEqual([
      '/verifikasi/9',
      '/verifikasi/4',
    ]);
    expect(attn.get('[data-action="lihat-semua"]').attributes('href')).toBe('/verifikasi');

    expect(wrapper.get('[data-section="tracking"]').text()).toContain('2 pengusul utama');

    const tren = wrapper.get('[data-section="tren"]');
    expect(tren.get('[data-value="rentang"]').text()).toBe('Jan – Des 2026');
    // Every other month, the last one and the highest one (July, 9)
    expect(tren.findAll('.tj-axis').map((t) => t.text())).toEqual([
      'Jan',
      'Mar',
      'Mei',
      'Jul',
      'Sep',
      'Nov',
      'Des',
    ]);
    expect(tren.findAll('.tj-peak')).toHaveLength(1);
    expect(tren.get('[data-peak]').text()).toBe('Jul');
    expect(tren.findAll('tr').map((tr) => tr.text())).toHaveLength(12);

    expect(wrapper.get('[data-role="pegawai"]').text()).toBe('Pegawai14.820');
    const pengguna = wrapper.get('[data-section="pengguna"]').text();
    for (const label of ['Pegawai', 'Admin Provinsi', 'Admin JF', 'Super Admin']) {
      expect(pengguna).toContain(label);
    }
    expect(pengguna).not.toContain('Pimpinan');
    expect(wrapper.text()).not.toContain('Tambah Admin Provinsi');
  });

  it('keeps the JF in the address and asks the server again; Reset Filter clears it', async () => {
    const { wrapper, router, calls } = await dashboard(ACTORS.tim_jf, data());
    await wrapper.get('#tj-jf').setValue('Statistisi');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ jf: 'Statistisi' });
    expect(calls('GET')).toContain('/api/dashboard?jf=Statistisi');

    await click(wrapper, '[data-action="reset-filter"]');
    expect(router.currentRoute.value.query).toEqual({});
  });

  it('opens Verifikasi from "Buka" and "Lihat semua"', async () => {
    const { wrapper, router } = await dashboard(ACTORS.tim_jf, data());
    await click(wrapper, '[data-action="buka"]');
    expect(router.currentRoute.value.fullPath).toBe('/verifikasi/9');
    await router.push('/dashboard');
    await flushPromises();
    await click(wrapper, '[data-action="lihat-semua"]');
    expect(router.currentRoute.value.name).toBe('verifikasi.index');
  });

  it('says so when the JF has no proposals, and keeps the users', async () => {
    const empty = data({
      jf: 'Dokter',
      ringkasan: { total: 0, selesai: 0, persenSelesai: 0, perStatus: [] },
      tracking: [],
      perluPerhatian: { total: 0, items: [] },
    });
    const { wrapper } = await dashboard(ACTORS.tim_jf, empty);
    expect(wrapper.get('[data-section="empty-jf"]').text()).toContain('Belum ada usulan JF Dokter');
    for (const section of ['ringkasan', 'tracking', 'perlu-perhatian', 'tren']) {
      expect(wrapper.find(`[data-section="${section}"]`).exists()).toBe(false);
    }
    expect(wrapper.find('[data-section="pengguna"]').exists()).toBe(true);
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
