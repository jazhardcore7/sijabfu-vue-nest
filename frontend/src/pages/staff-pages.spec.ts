import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  MonitoringData,
  MonitoringItem,
  PageMeta,
  StaffFilters,
  UsulanListItem,
  VerifikasiData,
  VerifikasiListData,
} from '../api/staff';
import type { StatusKey } from '../api/usulan';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const FILTERS: StaffFilters = {
  status: [
    { value: 'verifikasi', label: 'Verifikasi' },
    { value: 'disetujui', label: 'Disetujui (MS)' },
  ],
  satker: [{ value: 'pusat', label: 'Pusat' }],
  provinsi: [{ value: '32', label: '32 Jawa Barat' }],
};
const META: PageMeta = { page: 1, perPage: 15, total: 1 };

const listItem = (data: Partial<UsulanListItem> = {}): UsulanListItem => ({
  id: 5,
  statusKey: 'verifikasi',
  statusLabel: 'Verifikasi',
  hasilVerifikasi: null,
  catatan: null,
  namaLengkap: 'Budi',
  nip: '123',
  email: 'budi@example.test',
  satuanKerja: 'BPS RI',
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
  nomorSurat: '001/TEST',
  halSurat: 'Uji',
  submittedAt: '2026-12-02T20:00:00.000Z',
  diajukanOleh: 'Mandiri',
  hasSurat: false,
  hasSertifikat: false,
  hasilUkom: null,
  ...data,
});

/** Opens a page and gives the requests it sent below /api, without those of the session. */
async function open(
  path: string,
  handlers: Record<string, () => FakeResponse>,
  user: AuthUser = ACTORS.tim_jf,
) {
  const fetchMock = fakeApi(() => user, handlers);
  const requests = () =>
    fetchMock.mock.calls
      .map(([url, init]) => ({ method: init?.method ?? 'GET', url, body: init?.body }))
      .filter(({ url }) => !/^\/api\/(auth\/|chat\/unread-count$|notifications$)/.test(url));
  const json = () =>
    requests()
      .filter(({ method }) => method !== 'GET')
      .map(({ method, url, body }) => [method, url, JSON.parse(body as string)] as const);
  return { ...(await openApp(path)), requests, json };
}
async function click(wrapper: VueWrapper, selector: string) {
  await wrapper.get(selector).trigger('click');
  await flushPromises();
}
async function submit(wrapper: VueWrapper, form: string) {
  await wrapper.get(`[data-form="${form}"]`).trigger('submit');
  await flushPromises();
}

describe('Verifikasi list', () => {
  const openList = (path: string, data: Partial<VerifikasiListData> = {}) =>
    open(path, {
      'GET /api/verifikasi': () => ({
        body: { data: [listItem()], meta: META, filters: FILTERS, ...data },
      }),
    });

  it('FR-VB-1, FR-SATKER-18 shows the proposals with "Diajukan oleh"', async () => {
    const diajukanOleh = 'Admin Jabar (Admin Satuan Kerja Provinsi)';
    const { wrapper } = await openList('/verifikasi', {
      data: [listItem({ diajukanOleh, hasilVerifikasi: 'tms' })],
    });
    const row = wrapper.get('[data-usulan="5"]');
    for (const text of ['Budi', 'NIP 123', diajukanOleh, 'Hasil: TMS', '03 Des 2026 03:00']) {
      expect(row.text()).toContain(text);
    }
    expect(row.get('a').attributes('href')).toBe('/verifikasi/5');
    expect(wrapper.get('.group-count').text()).toBe('1 usulan');
    expect(wrapper.find('.pagination').exists()).toBe(false);
    expect(wrapper.find('[data-action="reset"]').exists()).toBe(false);
  });

  it('FR-VB-1 keeps filters and page in the address and asks the API for them', async () => {
    const { wrapper, router, requests } = await openList(
      '/verifikasi?q=budi&status=verifikasi&page=2',
      { meta: { page: 2, perPage: 15, total: 40 } },
    );
    const last = () => requests().at(-1)?.url;
    expect(last()).toBe('/api/verifikasi?q=budi&status=verifikasi&page=2');
    expect(wrapper.get<HTMLInputElement>('#vb-q').element.value).toBe('budi');
    expect(wrapper.get<HTMLSelectElement>('#vb-status').element.value).toBe('verifikasi');
    expect(wrapper.get('.pagination').text()).toContain('Menampilkan 16–30 dari 40 usulan');

    await click(wrapper, '[rel="next"]');
    expect(last()).toBe('/api/verifikasi?q=budi&status=verifikasi&page=3');

    // Other filters start at the first page
    await wrapper.get('#vb-q').setValue('  ');
    await wrapper.get('#vb-provinsi').setValue('32');
    await wrapper.get('[role="search"]').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/verifikasi?status=verifikasi&provinsi=32');
    expect(last()).toBe('/api/verifikasi?status=verifikasi&provinsi=32');

    await click(wrapper, '[data-action="reset"]');
    expect(last()).toBe('/api/verifikasi');
    expect(wrapper.get<HTMLSelectElement>('#vb-provinsi').element.value).toBe('');

    // Leaving the page asks for nothing more
    const verifikasi = () => requests().filter(({ url }) => url.startsWith('/api/verifikasi'));
    const before = verifikasi().length;
    await router.push('/regulasi');
    await flushPromises();
    expect(verifikasi()).toHaveLength(before);
  });

  it('has an empty state, and an error state with a way to try again', async () => {
    const empty = await openList('/verifikasi', { data: [], meta: { ...META, total: 0 } });
    expect(empty.wrapper.get('.empty-state').text()).toBe('Tidak ada usulan yang sesuai filter.');
    empty.wrapper.unmount();

    let fail = true;
    const { wrapper } = await open('/verifikasi', {
      'GET /api/verifikasi': () =>
        fail
          ? { status: 500, body: { message: 'Rusak' } }
          : { body: { data: [listItem()], meta: META, filters: FILTERS } },
    });
    expect(wrapper.get('.alert--error').text()).toContain('Rusak');
    fail = false;
    await click(wrapper, '[data-action="retry"]');
    expect(wrapper.find('[data-usulan="5"]').exists()).toBe(true);
  });
});

describe('Verifikasi detail', () => {
  const detail = (data: Partial<VerifikasiData> = {}): VerifikasiData => ({
    usulan: { ...listItem(), email: 'budi@example.test', catatan: 'Catatan <i>lama</i>' },
    logs: [
      {
        id: 1,
        from: null,
        to: 'Verifikasi',
        toStatus: 'verifikasi',
        actorRole: 'Pegawai',
        catatan: null,
        createdAt: '2026-12-02T20:00:00.000Z',
      },
    ],
    canReview: true,
    berkas: [
      {
        key: 'skp',
        label: 'SKP',
        file: { id: 7, originalName: 'skp.pdf', pemeriksaan: null, catatan: null },
      },
      {
        key: 'dupak',
        label: 'DUPAK',
        file: { id: 8, originalName: 'dupak.pdf', pemeriksaan: 'sesuai', catatan: 'Baik' },
      },
      { key: 'pas_foto', label: 'Pas Foto', file: null },
    ],
    ...data,
  });
  const openDetail = (
    data: () => VerifikasiData,
    handlers: Record<string, () => FakeResponse> = {},
  ) => open('/verifikasi/5', { 'GET /api/verifikasi/5': () => ({ body: data() }), ...handlers });
  const ok = (message: string) => () => ({ body: { message } });

  it('FR-VB-2 shows the data, the files with their links, and the history', async () => {
    const { wrapper } = await openDetail(() => detail());
    const text = wrapper.get('.pb-detail-grid').text();
    for (const value of ['Budi', 'Mandiri', '001/TEST', 'Catatan <i>lama</i>']) {
      expect(text).toContain(value);
    }
    const links = wrapper.findAll('[data-berkas="skp"] a').map((link) => link.attributes('href'));
    expect(links).toEqual([
      '/api/files/berkas/7?mode=preview',
      '/api/files/berkas/7?mode=download',
    ]);
    expect(wrapper.get('[data-berkas="pas_foto"]').text()).toContain('Belum diunggah');
    expect(wrapper.get('[data-section="timeline"]').text()).toContain('oleh Pegawai');
  });

  it('FR-VB-3 saves changed marks only, and a mark can be cleared', async () => {
    const { wrapper, json } = await openDetail(() => detail(), {
      'PUT /api/verifikasi/5/pemeriksaan': ok('Tersimpan'),
    });
    await wrapper.get('[data-berkas="skp"] [value="perlu_perbaikan"]').setValue();
    await wrapper.get('#catatan-berkas-7').setValue(' Buram ');
    await submit(wrapper, 'pemeriksaan');
    await wrapper.get('[data-berkas="dupak"] [data-action="hapus-tanda"]').trigger('click');
    expect(wrapper.find('[data-berkas="dupak"] [data-action="hapus-tanda"]').exists()).toBe(false);
    expect(document.activeElement?.closest('[data-berkas]')?.getAttribute('data-berkas')).toBe(
      'dupak',
    );
    await submit(wrapper, 'pemeriksaan');

    const url = '/api/verifikasi/5/pemeriksaan';
    expect(json()).toEqual([
      ['PUT', url, { pemeriksaan: [{ id: 7, hasil: 'perlu_perbaikan', catatan: 'Buram' }] }],
      ['PUT', url, { pemeriksaan: [{ id: 8, hasil: null, catatan: 'Baik' }] }],
    ]);
    expect(wrapper.get('.alert--success').text()).toBe('Tersimpan');
  });

  it('FR-VB-4 a decision needs a confirmation and is sent once', async () => {
    let data = detail();
    const { wrapper, json } = await openDetail(() => data, {
      'POST /api/verifikasi/5/keputusan': () => {
        data = detail({ canReview: false });
        return { body: { message: 'Disetujui' } };
      },
    });
    const dialog = wrapper.get<HTMLDialogElement>('[data-modal="ms"]');
    await click(wrapper, '[data-action="keputusan-ms"]');
    expect(dialog.element.open).toBe(true);
    expect(dialog.text()).toContain('Budi');
    expect(json()).toEqual([]);
    await dialog.findAll('button')[0].trigger('click');
    expect(dialog.element.open).toBe(false);

    await click(wrapper, '[data-action="keputusan-ms"]');
    void wrapper.get('[data-action="konfirmasi-ms"]').trigger('click');
    await click(wrapper, '[data-action="konfirmasi-ms"]');
    expect(json()).toEqual([['POST', '/api/verifikasi/5/keputusan', { hasil: 'ms', catatan: '' }]]);
    expect(wrapper.get('.alert--success').text()).toBe('Disetujui');
    expect(wrapper.find('[data-section="keputusan"]').exists()).toBe(false);
  });

  it('FR-VB-4 saves unsaved marks before the decision', async () => {
    const { wrapper, json } = await openDetail(() => detail(), {
      'PUT /api/verifikasi/5/pemeriksaan': ok('Tersimpan'),
      'POST /api/verifikasi/5/keputusan': ok('Perbaikan'),
    });
    await wrapper.get('[data-berkas="skp"] [value="perlu_perbaikan"]').setValue();
    await wrapper.get('#catatanKeputusan').setValue('Ganti SKP');
    await click(wrapper, '[data-action="keputusan-tms"]');
    await click(wrapper, '[data-action="konfirmasi-tms"]');
    expect(json().map(([method, , body]) => [method, body])).toEqual([
      ['PUT', { pemeriksaan: [{ id: 7, hasil: 'perlu_perbaikan', catatan: '' }] }],
      ['POST', { hasil: 'tms', catatan: 'Ganti SKP' }],
    ]);
  });

  it('FR-VB-4 shows why a decision was refused and keeps the note', async () => {
    const { wrapper } = await openDetail(() => detail(), {
      'POST /api/verifikasi/5/keputusan': () => ({ status: 422, body: { message: 'Ditolak' } }),
    });
    await wrapper.get('#catatanKeputusan').setValue('Catatan saya');
    await click(wrapper, '[data-action="keputusan-tms"]');
    await click(wrapper, '[data-action="konfirmasi-tms"]');
    expect(wrapper.get('.alert--error').text()).toBe('Ditolak');
    expect(wrapper.get<HTMLTextAreaElement>('#catatanKeputusan').element.value).toBe(
      'Catatan saya',
    );
  });

  it('FR-VB-3, FR-VB-5 is read-only outside verifikasi', async () => {
    const { wrapper } = await openDetail(() => detail({ canReview: false }));
    expect(wrapper.get('[data-form="pemeriksaan"]').text()).toContain(
      'Pemeriksaan hanya dapat diubah saat status Verifikasi',
    );
    expect(wrapper.get('[data-berkas="skp"] fieldset').attributes()).toHaveProperty('disabled');
    expect(wrapper.get('#catatan-berkas-7').attributes()).toHaveProperty('disabled');
    for (const action of ['simpan-pemeriksaan', 'hapus-tanda', 'keputusan-ms', 'keputusan-tms']) {
      expect(wrapper.find(`[data-action="${action}"]`).exists()).toBe(false);
    }
  });

  it('FR-VB-2 shows the 404 page for a draft or unknown proposal', async () => {
    const { wrapper, router } = await open('/verifikasi/9', {
      'GET /api/verifikasi/9': () => ({ status: 404, body: { message: 'Tidak ada' } }),
    });
    expect(wrapper.get('.empty-state-title').text()).toBe('404 - Halaman tidak ditemukan');
    expect(router.currentRoute.value.path).toBe('/verifikasi/9');
  });
});

describe('Monitoring page', () => {
  const item = (statusKey: StatusKey, data: Partial<MonitoringItem> = {}): MonitoringItem => ({
    ...listItem({ statusKey, statusLabel: `Label ${statusKey}` }),
    progress: 25,
    stages: [
      { key: 'verifikasi', label: 'Verifikasi', state: 'done' },
      { key: 'disetujui', label: 'Disetujui', state: 'active' },
    ],
    rollbackTo: [],
    ...data,
  });
  const view = (data: MonitoringItem[]): MonitoringData => ({
    data,
    meta: META,
    filters: FILTERS,
    counts: { total: 9, verifikasi: 4, perbaikan: 0, disetujui: 5, ditetapkan: 0, selesai: 0 },
  });
  const openMonitoring = (
    data: () => MonitoringItem[],
    handlers: Record<string, () => FakeResponse> = {},
    path = '/monitoring',
  ) => open(path, { 'GET /api/monitoring': () => ({ body: view(data()) }), ...handlers });
  async function choose(wrapper: VueWrapper, id: string) {
    const input = wrapper.get<HTMLInputElement>(id);
    const file = new File(['%PDF-'], 'surat.pdf', { type: 'application/pdf' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
  }

  it('stage 3: Pimpinan reads the cards without actions or files', async () => {
    const { wrapper } = await open(
      '/monitoring',
      {
        'GET /api/monitoring': () => ({
          body: view([
            item('verifikasi', { id: 5 }),
            item('disetujui', { id: 6 }),
            item('selesai', { id: 7, hasSurat: true, hasSertifikat: true, hasilUkom: 'Kompeten' }),
          ]),
        }),
      },
      ACTORS.pimpinan,
    );
    expect(wrapper.findAll('[data-usulan]')).toHaveLength(3);
    for (const selector of [
      '.control-panel-box',
      '[data-action="ke-verifikasi"]',
      '[data-form]',
      '[data-action="rollback"]',
      '[data-action="preview-surat"]',
      '[data-action="preview-sertifikat"]',
    ]) {
      expect([selector, wrapper.find(selector).exists()]).toEqual([selector, false]);
    }
    expect(wrapper.get('[data-usulan="7"]').text()).toContain('Hasil UKOM: Kompeten');
    expect(wrapper.get('.page-header-desc').text()).not.toContain('terbitkan surat usulan');
  });

  it('FR-MON-1 counts are links that keep the other filters and drop the page', async () => {
    const { wrapper } = await openMonitoring(
      () => [item('disetujui')],
      {},
      '/monitoring?status=disetujui&satker=pusat&q=budi&page=2',
    );
    const stat = (key: string) => wrapper.get(`[data-stat="${key}"]`);
    expect(stat('total').get('.stat-count').text()).toBe('9');
    expect(stat('verifikasi').get('.stat-count').text()).toBe('4');
    expect(stat('verifikasi').attributes('href')).toBe(
      '/monitoring?status=verifikasi&q=budi&satker=pusat',
    );
    expect(stat('total').attributes('href')).toBe('/monitoring?q=budi&satker=pusat');
    expect(stat('disetujui').attributes('aria-current')).toBe('true');
    expect(stat('total').attributes('aria-current')).toBeUndefined();
  });

  it('FR-MON-1, FR-SATKER-18 a card shows progress, tracker, notes as text and documents', async () => {
    const { wrapper } = await openMonitoring(() => [
      item('selesai', {
        catatan: '<b>Catatan</b>',
        hasSurat: true,
        hasSertifikat: true,
        hasilUkom: 'Kompeten',
      }),
    ]);
    const card = wrapper.get('[data-usulan="5"]');
    const text = card.text().replace(/\s+/g, ' ');
    expect(text).toContain('Diajukan oleh: Mandiri');
    expect(text).toContain('Label selesai (25%)');
    expect(text).toContain('Verifikasi · Selesai');
    expect(text).toContain('Disetujui · Sedang Diproses');
    expect(text).toContain('Catatan terbaru: <b>Catatan</b>');
    expect(text).toContain('Hasil UKOM: Kompeten');
    expect(text).toContain('Usulan telah selesai.');
    expect(card.get('[data-action="preview-surat"]').attributes('href')).toBe(
      '/api/files/surat/5?mode=preview',
    );
    expect(card.get('[data-action="preview-sertifikat"]').attributes('href')).toBe(
      '/api/files/sertifikat/5?mode=preview',
    );
  });

  it.each<[StatusKey, string]>([
    ['verifikasi', 'Keputusan MS/TMS dilakukan di halaman Verifikasi Berkas.'],
    ['perbaikan', 'Menunggu pegawai memperbaiki dan mengirim ulang berkas.'],
  ])('FR-MON-2 at %s the way leads to Verifikasi', async (status, hint) => {
    const { wrapper } = await openMonitoring(() => [item(status)]);
    expect(wrapper.get('[data-action="ke-verifikasi"]').attributes('href')).toBe('/verifikasi/5');
    expect(wrapper.get('.mon-hint').text()).toBe(hint);
    expect(wrapper.find('[data-form]').exists()).toBe(false);
  });

  it('FR-MON-4 "Tetapkan" sends the surat once and shows the result', async () => {
    let data = [item('disetujui')];
    const { wrapper, requests } = await openMonitoring(() => data, {
      'POST /api/monitoring/5/tetapkan': () => {
        data = [item('ditetapkan')];
        return { body: { message: 'Budi: Ditetapkan' } };
      },
    });
    await choose(wrapper, '#surat-5');
    await wrapper.get('#catatan-5').setValue('Untuk Budi');
    void wrapper.get('[data-form="tetapkan"]').trigger('submit');
    await submit(wrapper, 'tetapkan');

    const posts = requests().filter(({ method }) => method === 'POST');
    expect(posts).toHaveLength(1);
    const body = posts[0].body as FormData;
    expect((body.get('surat') as File).name).toBe('surat.pdf');
    expect(body.get('catatan')).toBe('Untuk Budi');
    expect(wrapper.get('.alert--success').text()).toBe('Budi: Ditetapkan');
    // The next step starts empty
    expect(wrapper.get<HTMLInputElement>('#catatan-5').element.value).toBe('');
    expect(wrapper.find('[data-form="selesaikan"]').exists()).toBe(true);
  });

  it('FR-MON-4 "Selesai" sends the sertifikat and hasil UKOM', async () => {
    const { wrapper, requests } = await openMonitoring(() => [item('ditetapkan')], {
      'POST /api/monitoring/5/selesaikan': () => ({ body: { message: 'Budi: Selesai' } }),
    });
    expect(wrapper.get('[data-form="selesaikan"] button').text()).toBe('Selesai');
    await choose(wrapper, '#sertifikat-5');
    await wrapper.get('#hasilUkom-5').setValue('Kompeten');
    await submit(wrapper, 'selesaikan');
    const body = requests().find(({ method }) => method === 'POST')?.body as FormData;
    expect((body.get('sertifikat') as File).name).toBe('surat.pdf');
    expect(body.get('hasilUkom')).toBe('Kompeten');
  });

  it('FR-MON-4 shows a refused file at its field and keeps the input', async () => {
    const { wrapper } = await openMonitoring(() => [item('disetujui')], {
      'POST /api/monitoring/5/tetapkan': () => ({
        status: 422,
        body: { message: 'x', errors: { surat: ['Surat usulan harus berformat PDF.'] } },
      }),
    });
    await wrapper.get('#catatan-5').setValue('Tetap ada');
    await submit(wrapper, 'tetapkan');
    expect(wrapper.get('#surat-5-error').text()).toBe('Surat usulan harus berformat PDF.');
    expect(wrapper.get('#surat-5').attributes('aria-describedby')).toBe('surat-5-error');
    expect(document.activeElement?.id).toBe('surat-5');
    expect(wrapper.get<HTMLInputElement>('#catatan-5').element.value).toBe('Tetap ada');
  });

  it('FR-MON-2 after a refused transition shows the reason and the real status', async () => {
    let data = [item('disetujui')];
    const { wrapper } = await openMonitoring(() => data, {
      'POST /api/monitoring/5/tetapkan': () => {
        data = [item('verifikasi')];
        return { status: 422, body: { message: 'Tidak diizinkan.' } };
      },
    });
    await submit(wrapper, 'tetapkan');
    expect(wrapper.get('.alert--error').text()).toBe('Tidak diizinkan.');
    expect(wrapper.find('[data-form="tetapkan"]').exists()).toBe(false);
  });

  it('FR-MON-5 rollback asks for a target and a reason in a dialog', async () => {
    const rollbackTo = [
      { value: 'verifikasi' as const, label: 'Verifikasi' },
      { value: 'disetujui' as const, label: 'Disetujui (MS)' },
    ];
    const { wrapper, json } = await openMonitoring(() => [item('ditetapkan', { rollbackTo })], {
      'POST /api/monitoring/5/rollback': () => ({ body: { message: 'Budi: Dikembalikan' } }),
    });
    const dialog = wrapper.get<HTMLDialogElement>('dialog');
    await click(wrapper, '[data-action="rollback"]');
    expect(dialog.element.open).toBe(true);
    expect(dialog.findAll('option').map((option) => option.text())).toEqual([
      'Verifikasi',
      'Disetujui (MS)',
    ]);
    await wrapper.get('#keStatus-5').setValue('disetujui');
    await wrapper.get('#alasan-5').setValue('Nomor salah');
    await submit(wrapper, 'rollback');
    expect(json()).toEqual([
      ['POST', '/api/monitoring/5/rollback', { keStatus: 'disetujui', alasan: 'Nomor salah' }],
    ]);
    expect(dialog.element.open).toBe(false);
    expect(wrapper.get('.alert--success').text()).toBe('Budi: Dikembalikan');
  });

  it('FR-MON-5 shows no rollback when the API offers none', async () => {
    const { wrapper } = await openMonitoring(() => [item('ditetapkan')]);
    expect(wrapper.find('[data-action="rollback"]').exists()).toBe(false);
  });

  it('has an empty state', async () => {
    const { wrapper } = await openMonitoring(() => []);
    expect(wrapper.get('.empty-state').text()).toContain('Tidak ada usulan ditemukan');
  });
});
