import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PelacakanData,
  PelacakanListData,
  PengajuanData,
  PengajuanListData,
  StatusKey,
  TrackerData,
} from '../api/usulan';
import { formatDateTime } from '../layouts/datetime';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const VALUES = {
  nomorSurat: '001/TEST',
  halSurat: 'Uji',
  satuanKerja: 'BPS RI Pusat',
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
};
const FILE = { id: 7, originalName: 'skp.pdf', perluPerbaikan: false, catatan: null };

function pengajuan(
  statusKey: StatusKey | null | 'none',
  data: Partial<PengajuanData> = {},
): PengajuanData {
  const usulan = {
    statusKey: statusKey === 'none' ? null : statusKey,
    statusLabel: String(statusKey),
    catatan: null,
    namaLengkap: 'Budi',
    jabatanFungsional: 'Statistisi',
    jenisUsulan: 'Inpassing',
  };
  return {
    // An existing proposal has the id 9; 'none' is the form of a new one
    id: statusKey === 'none' ? null : 9,
    usulan: statusKey === 'none' ? null : usulan,
    form: { ...VALUES },
    identity: { name: 'Budi', nip: '123', email: 'budi@example.test', jabatan: null },
    berkas: [
      { key: 'skp', label: 'SKP', file: FILE },
      { key: 'dupak', label: 'DUPAK', file: null },
    ],
    jabatanFungsionalList: ['Statistisi', 'Arsiparis'],
    jenisUsulanList: ['Inpassing'],
    maxMb: 5,
    submittedByOther: false,
    ...data,
  };
}

const tracker = (statusKey: StatusKey, data: Partial<TrackerData> = {}): TrackerData => ({
  usulan: {
    ...VALUES,
    id: 5,
    statusKey,
    statusLabel: 'Label status',
    hasilVerifikasi: null,
    catatan: 'Catatan <i>tim</i>',
    namaLengkap: 'Budi',
    nip: '123',
    email: 'budi@example.test',
    submittedAt: '2026-12-02T20:00:00.000Z',
    diajukanOleh: 'Mandiri',
  },
  progress: 50,
  stages: [
    { key: 'verifikasi', label: 'Verifikasi (Perbaikan)', desc: '', state: 'done' },
    { key: 'disetujui', label: 'Disetujui (MS/TMS)', desc: '', state: 'active' },
  ],
  flaggedBerkas: [],
  surat: null,
  sertifikat: null,
  logs: [],
  ...data,
});

describe('Pengajuan form', () => {
  /**
   * `handlers` by path below /api/pengajuan; the data is read at each load. The form of a new
   * proposal opens at /pengajuan/baru, an existing one (id 9) at /pengajuan/9.
   */
  async function open(
    data: () => PengajuanData,
    handlers: Record<string, () => FakeResponse> = {},
  ) {
    const fetchMock = fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan/baru': () => ({ body: data() }),
      'GET /api/pengajuan/9': () => ({ body: data() }),
      'GET /api/pelacakan/9': () => ({ body: { detail: tracker('verifikasi'), canFix: false } }),
      ...Object.fromEntries(
        Object.entries(handlers).map(([path, handler]) => [`POST /api/pengajuan${path}`, handler]),
      ),
    });
    const posts = () =>
      fetchMock.mock.calls
        .filter(([, init]) => init?.method === 'POST')
        .map(([url, init]) => ({ url, body: init?.body }));
    return { ...(await openApp(data().id ? '/pengajuan/9' : '/pengajuan/baru')), posts };
  }
  async function click(wrapper: VueWrapper, action: string) {
    await wrapper.get(`[data-action="${action}"]`).trigger('click');
    await flushPromises();
  }
  async function choose(wrapper: VueWrapper, key: string) {
    const input = wrapper.get<HTMLInputElement>(`#berkas-${key}`);
    const file = new File(['%PDF-'], `${key}.pdf`, { type: 'application/pdf' });
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
    await input.trigger('change');
  }

  it('FR-PU-2, FR-PU-3 shows the read-only identity, the fields and the slots', async () => {
    const { wrapper } = await open(() => pengajuan('none'));
    expect(wrapper.get<HTMLInputElement>('#fu-nip').element.value).toBe('123');
    expect(wrapper.get('#fu-nip').attributes()).toHaveProperty('readonly');
    expect(wrapper.get<HTMLInputElement>('#satuanKerja').element.value).toBe('BPS RI Pusat');
    expect(wrapper.findAll('#jabatanFungsional option')).toHaveLength(3);
    expect(wrapper.findAll('[data-slot]').map((slot) => slot.attributes('data-slot'))).toEqual([
      'skp',
      'dupak',
    ]);
    const links = wrapper.findAll('[data-slot="skp"] a').map((link) => link.attributes('href'));
    expect(links).toEqual([
      '/api/files/berkas/7?mode=preview',
      '/api/files/berkas/7?mode=download',
    ]);
  });

  it('FR-PU-4 "Simpan" creates the proposal once, then edits it by its id', async () => {
    let data = pengajuan('none');
    const { wrapper, router, posts } = await open(() => data, {
      '': () => {
        data = pengajuan(null, { form: { ...VALUES, nomorSurat: '002' } });
        return { body: { id: 9, message: 'Tersimpan' } };
      },
      '/9': () => ({ body: { id: 9, message: 'Tersimpan lagi' } }),
    });
    await wrapper.get('#nomorSurat').setValue('002');
    await choose(wrapper, 'dupak');
    // A double click sends one request
    void wrapper.get('[data-action="simpan"]').trigger('click');
    await click(wrapper, 'simpan');

    expect(posts()).toHaveLength(1);
    const body = posts()[0].body as FormData;
    expect(Object.fromEntries(body)).toMatchObject({
      ...VALUES,
      aksi: 'simpan',
      nomorSurat: '002',
    });
    expect((body.get('berkas[dupak]') as File).name).toBe('dupak.pdf');
    expect(body.has('berkas[skp]')).toBe(false);
    expect(router.currentRoute.value.fullPath).toBe('/pengajuan/9');
    expect(wrapper.get('.alert--success').text()).toBe('Tersimpan');

    // The file is saved, so it is not sent again; the proposal is now saved by its id
    await click(wrapper, 'simpan');
    expect(posts()[1].url).toBe('/api/pengajuan/9');
    expect((posts()[1].body as FormData).has('berkas[dupak]')).toBe(false);
  });

  it('FR-PU-4 "Kirim Usulan" opens the tracker of this proposal with the message', async () => {
    const { wrapper, router, posts } = await open(() => pengajuan(null), {
      '/9': () => ({ body: { id: 9, message: 'Terkirim' } }),
    });
    await click(wrapper, 'kirim-usulan');
    expect(posts()[0].url).toBe('/api/pengajuan/9');
    expect((posts()[0].body as FormData).get('aksi')).toBe('kirim');
    expect(router.currentRoute.value.fullPath).toBe('/pelacakan-status/9');
    expect(wrapper.get('.alert--success').text()).toBe('Terkirim');
  });

  it('FR-PU-4 shows what is missing, with the files that were saved meanwhile', async () => {
    let data = pengajuan('none', { berkas: [{ key: 'skp', label: 'SKP', file: null }] });
    const { wrapper, router } = await open(() => data, {
      // A new proposal is saved first, then sent
      '': () => {
        data = pengajuan(null);
        return { body: { id: 9, message: 'Tersimpan' } };
      },
      '/9': () => ({ status: 422, body: { message: 'Berkas yang belum diunggah: DUPAK.' } }),
    });
    expect(wrapper.text()).not.toContain('skp.pdf');
    await click(wrapper, 'kirim-usulan');
    expect(router.currentRoute.value.fullPath).toBe('/pengajuan/9');
    expect(wrapper.get('.alert--error').text()).toBe('Berkas yang belum diunggah: DUPAK.');
    expect(wrapper.text()).toContain('skp.pdf');
  });

  it('FR-PU-3 shows a validation error at its field and slot and keeps the input', async () => {
    const { wrapper, posts } = await open(() => pengajuan('none'), {
      '': () => ({
        status: 422,
        body: {
          message: 'x',
          errors: { nomorSurat: ['Nomor salah.'], 'berkas.dupak': ['Harus PDF.'] },
        },
      }),
    });
    await wrapper.get('#nomorSurat').setValue('baru');
    await choose(wrapper, 'dupak');
    await click(wrapper, 'simpan');

    expect(wrapper.get('#nomorSurat-error').text()).toBe('Nomor salah.');
    expect(wrapper.get('#nomorSurat').attributes('aria-describedby')).toBe('nomorSurat-error');
    expect(wrapper.get('#berkas-dupak-error').text()).toBe('Harus PDF.');
    expect(wrapper.findAll('[data-section="validation-errors"] li')).toHaveLength(2);
    expect(wrapper.get<HTMLInputElement>('#nomorSurat').element.value).toBe('baru');

    await click(wrapper, 'simpan');
    expect((posts()[1].body as FormData).has('berkas[dupak]')).toBe(true);
  });

  it('FR-PU-5 in perbaikan: banner, flagged file, and "Kirim Ulang" saves changes first', async () => {
    const catatan = '<b>Ganti SKP</b>';
    const usulan = { ...pengajuan('perbaikan').usulan!, catatan };
    const flagged = { ...FILE, perluPerbaikan: true, catatan: 'Buram' };
    const { wrapper, router, posts } = await open(
      () =>
        pengajuan('perbaikan', { usulan, berkas: [{ key: 'skp', label: 'SKP', file: flagged }] }),
      {
        '/9': () => ({ body: { id: 9, message: 'Tersimpan' } }),
        '/9/kirim-ulang': () => ({ body: { message: 'Terkirim ulang' } }),
      },
    );
    // Shown as text, not as HTML
    expect(wrapper.get('[data-section="perbaikan-banner"]').text()).toContain(catatan);
    expect(wrapper.get('.is-flagged').text()).toContain('Perlu perbaikan: Buram');
    expect(wrapper.find('[data-action="kirim-usulan"]').exists()).toBe(false);

    await wrapper.get('#halSurat').setValue('Diperbaiki');
    await click(wrapper, 'kirim-ulang');
    expect(posts().map(({ url }) => url)).toEqual([
      '/api/pengajuan/9',
      '/api/pengajuan/9/kirim-ulang',
    ]);
    expect((posts()[0].body as FormData).get('halSurat')).toBe('Diperbaiki');
    expect(router.currentRoute.value.fullPath).toBe('/pelacakan-status/9');
  });

  it('FR-PU-5 "Kirim Ulang" without changes only resends', async () => {
    const { wrapper, posts } = await open(() => pengajuan('perbaikan'), {
      '/9/kirim-ulang': () => ({ body: { message: 'Terkirim ulang' } }),
    });
    await click(wrapper, 'kirim-ulang');
    expect(posts().map(({ url }) => url)).toEqual(['/api/pengajuan/9/kirim-ulang']);
  });

  it('FR-PU-5 is read-only in the other states, with the files', async () => {
    const { wrapper } = await open(() => pengajuan('verifikasi', { form: null }));
    expect(wrapper.find('#formPengajuan').exists()).toBe(false);
    expect(wrapper.find('[data-action="sinkron-simpeg"]').exists()).toBe(false);
    expect(wrapper.get('[data-section="usulan-diproses"]').text()).toContain('verifikasi');
    expect(wrapper.findAll('[data-section="berkas-readonly"] a')).toHaveLength(2);
  });

  it('FR-PU-6 says who submitted it', async () => {
    const { wrapper } = await open(() =>
      pengajuan('perbaikan', { form: null, submittedByOther: true }),
    );
    expect(wrapper.get('[data-section="diajukan-admin"]').text()).toContain(
      'Usulan ini diajukan oleh Admin Satuan Kerja Provinsi.',
    );
    expect(wrapper.find('#formPengajuan').exists()).toBe(false);
  });

  it('FR-PU-1 sync updates identity and Satuan Kerja and keeps other input', async () => {
    let data = pengajuan('none');
    let ok = true;
    const { wrapper } = await open(() => data, {
      '/sinkron': () => {
        data = pengajuan('none', { identity: { ...data.identity, jabatan: 'Baru' } });
        return { body: { ok, message: ok ? 'Sinkron' : 'Gagal', unitKerja: 'Unit SIMPEG' } };
      },
    });
    await wrapper.get('#nomorSurat').setValue('belum disimpan');
    await click(wrapper, 'sinkron-simpeg');
    expect(wrapper.get('.alert--success').text()).toBe('Sinkron');
    expect(wrapper.get<HTMLInputElement>('#fu-jabatan').element.value).toBe('Baru');
    expect(wrapper.get<HTMLInputElement>('#satuanKerja').element.value).toBe('Unit SIMPEG');
    expect(wrapper.get<HTMLInputElement>('#nomorSurat').element.value).toBe('belum disimpan');

    ok = false;
    await wrapper.get('#satuanKerja').setValue('Milik saya');
    await click(wrapper, 'sinkron-simpeg');
    expect(wrapper.get('.alert--warning').text()).toBe('Gagal');
    expect(wrapper.get<HTMLInputElement>('#satuanKerja').element.value).toBe('Milik saya');
  });

  it('shows an error with a way to try again', async () => {
    let fail = true;
    fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan/baru': () =>
        fail ? { status: 500, body: { message: 'Rusak' } } : { body: pengajuan('none') },
    });
    const { wrapper } = await openApp('/pengajuan/baru');
    expect(wrapper.get('.alert--error').text()).toContain('Rusak');
    fail = false;
    await click(wrapper, 'retry');
    expect(wrapper.find('.alert--error').exists()).toBe(false);
    expect(wrapper.find('#formPengajuan').exists()).toBe(true);
  });

  it('FR-SATKER-6 gives the specific reason, at the menu address and after a sync', async () => {
    fakeApi(() => ACTORS.pegawai_daerah);
    const direct = await openApp('/pengajuan');
    expect(direct.router.currentRoute.value.path).toBe('/403');
    expect(direct.wrapper.get('.empty-state-text').text()).toBe('Pesan pegawai daerah');
    direct.wrapper.unmount();

    let allowed = true;
    fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan/baru': () =>
        allowed
          ? { body: pengajuan('none') }
          : { status: 403, body: { message: 'Kini pegawai daerah' } },
      'POST /api/pengajuan/sinkron': () => {
        allowed = false;
        return { body: { ok: true, message: 'Sinkron', unitKerja: null } };
      },
    });
    const { wrapper, router } = await openApp('/pengajuan/baru');
    await click(wrapper, 'sinkron-simpeg');
    expect(router.currentRoute.value.path).toBe('/403');
    expect(wrapper.get('.empty-state-text').text()).toBe('Kini pegawai daerah');
  });
});

describe('Pengajuan list', () => {
  const item = (id: number, data: Partial<PengajuanListData['data'][number]> = {}) => ({
    id,
    statusKey: 'verifikasi' as StatusKey | null,
    statusLabel: 'Verifikasi',
    jabatanFungsional: 'Statistisi',
    jenisUsulan: 'Inpassing',
    nomorSurat: `00${id}/TEST`,
    updatedAt: '2026-12-02T20:00:00.000Z',
    editable: false,
    submittedByOther: false,
    ...data,
  });

  it('FR-PU-6 lists the own proposals with a way to start a new one', async () => {
    fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan': () => ({
        body: {
          data: [
            item(3, { statusKey: null, statusLabel: 'Draf', editable: true }),
            item(2, { submittedByOther: true, jenisUsulan: 'Konsultasi JF' }),
          ],
          canCreate: true,
        } satisfies PengajuanListData,
      }),
      'GET /api/pengajuan/baru': () => ({ body: pengajuan('none') }),
    });
    const { wrapper, router } = await openApp('/pengajuan');
    const rows = wrapper.findAll('[data-usulan]');
    expect(rows.map((tr) => tr.attributes('data-usulan'))).toEqual(['3', '2']);
    expect(rows[0].get('[data-action="lengkapi"]').attributes('href')).toBe('/pengajuan/3');
    expect(rows[1].get('[data-action="lihat"]').attributes('href')).toBe('/pengajuan/2');
    expect(rows[1].text()).toContain('Diajukan oleh Admin Satuan Kerja');

    await wrapper.get('[data-action="usulan-baru"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/pengajuan/baru');
    expect(wrapper.find('#formPengajuan').exists()).toBe(true);
  });

  it('FR-SATKER-6 hides "Ajukan Usulan Baru" when the pegawai may only finish their own', async () => {
    fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan': () => ({
        body: { data: [item(4, { statusKey: 'perbaikan', editable: true })], canCreate: false },
      }),
    });
    const { wrapper } = await openApp('/pengajuan');
    expect(wrapper.find('[data-action="usulan-baru"]').exists()).toBe(false);
    expect(wrapper.find('[data-action="lengkapi"]').exists()).toBe(true);
  });

  it('FR-PU-6 says when there is no proposal yet', async () => {
    fakeApi(() => ACTORS.pegawai_pusat, {
      'GET /api/pengajuan': () => ({ body: { data: [], canCreate: true } }),
    });
    const { wrapper } = await openApp('/pengajuan');
    expect(wrapper.get('[data-section="belum-ada-usulan"]').text()).toContain('Belum ada usulan');
  });
});

describe('Pelacakan page', () => {
  /** The tracker of proposal 5. */
  async function open(data: PelacakanData) {
    fakeApi(() => ACTORS.pegawai_pusat, { 'GET /api/pelacakan/5': () => ({ body: data }) });
    return (await openApp('/pelacakan-status/5')).wrapper;
  }

  it('FR-PS-1 shows tracker, progress and timeline in Jakarta time', async () => {
    const log = { id: 1, from: null, to: 'Verifikasi', toStatus: 'verifikasi' as const };
    const wrapper = await open({
      detail: tracker('disetujui', {
        logs: [
          { ...log, actorRole: 'Pegawai', catatan: null, createdAt: '2026-12-02T20:05:00.000Z' },
        ],
      }),
      canFix: true,
    });
    expect(wrapper.text()).toContain('Dikirim: 03 Des 2026');
    expect(wrapper.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('50');
    expect(
      wrapper.findAll('[data-stage]').map((stage) => stage.get('.pb-step-badge').text()),
    ).toEqual(['Selesai', 'Sedang Diproses']);
    const timeline = wrapper.get('[data-log-to="verifikasi"]').text().replace(/\s+/g, ' ');
    expect(timeline).toContain('03 Des 2026 03:05');
    expect(timeline).toContain('Dikirim → Verifikasi');
    expect(timeline).toContain('oleh Pegawai');
    expect(wrapper.get('[data-section="catatan-terbaru"]').text()).toContain('Catatan <i>tim</i>');
    // Only in perbaikan
    expect(wrapper.find('[data-section="perbaikan-banner"]').exists()).toBe(false);
    expect(wrapper.find('[data-action="perbaiki"]').exists()).toBe(false);
    expect(wrapper.find('[data-section="surat-usulan"]').exists()).toBe(false);
  });

  it.each([true, false])(
    'FR-PS-2, FR-PS-3, FR-SATKER-13 perbaikan banner; the fix link only when canFix (%s)',
    async (canFix) => {
      const detail = tracker('perbaikan', {
        flaggedBerkas: [{ label: 'DUPAK', catatan: 'Kedaluwarsa' }],
      });
      detail.usulan.hasilVerifikasi = 'tms';
      const wrapper = await open({ detail, canFix });
      const banner = wrapper.get('[data-section="perbaikan-banner"]');
      expect(banner.text()).toContain('Catatan <i>tim</i>');
      expect(banner.get('li').text()).toBe('DUPAK: Kedaluwarsa');
      expect(wrapper.get('[data-hasil="tms"]').text()).toBe('Hasil Verifikasi: TMS');
      expect(banner.find('[data-action="perbaiki"]').exists()).toBe(canFix);
      expect(wrapper.find('main a[href="/pengajuan/5"]').exists()).toBe(canFix);
    },
  );

  it('FR-PS-4, FR-PS-5 links surat and sertifikat and shows hasil UKOM', async () => {
    const wrapper = await open({
      detail: tracker('selesai', {
        surat: { uploaded: true },
        sertifikat: { uploaded: true, hasilUkom: 'Kompeten' },
      }),
      canFix: false,
    });
    const hrefs = ['surat', 'sertifikat'].flatMap((type) =>
      ['preview', 'download'].map((mode) =>
        wrapper.get(`[data-action="${mode}-${type}"]`).attributes('href'),
      ),
    );
    expect(hrefs).toEqual([
      '/api/files/surat/5?mode=preview',
      '/api/files/surat/5?mode=download',
      '/api/files/sertifikat/5?mode=preview',
      '/api/files/sertifikat/5?mode=download',
    ]);
    expect(wrapper.get('[data-section="hasil-ukom"]').text()).toBe('Hasil UKOM: Kompeten');
  });

  it('FR-PS-4 says "Dokumen belum diunggah" for a missing document', async () => {
    const wrapper = await open({
      detail: tracker('ditetapkan', { surat: { uploaded: false } }),
      canFix: false,
    });
    expect(wrapper.get('[data-section="surat-usulan"]').text()).toContain('Dokumen belum diunggah');
    expect(wrapper.find('[data-action="download-surat"]').exists()).toBe(false);
  });

  /** The list of sent proposals. */
  async function openList(data: PelacakanListData, actor = ACTORS.pegawai_pusat) {
    fakeApi(() => actor, {
      'GET /api/pelacakan': () => ({ body: data }),
      'GET /api/pelacakan/5': () => ({ body: { detail: tracker('verifikasi'), canFix: false } }),
    });
    return openApp('/pelacakan-status');
  }
  const row = (id: number, data: Partial<PelacakanListData['data'][number]> = {}) => ({
    id,
    statusKey: 'verifikasi' as const,
    statusLabel: 'Verifikasi',
    progress: 0,
    jabatanFungsional: 'Statistisi',
    jenisUsulan: 'Inpassing',
    nomorSurat: `00${id}/TEST`,
    submittedAt: '2026-12-02T20:00:00.000Z',
    diajukanSendiri: true,
    ...data,
  });

  it('FR-PU-6 lists every sent proposal, each opening its tracker', async () => {
    const { wrapper, router } = await openList({
      data: [
        row(5),
        row(4, {
          statusKey: 'selesai',
          statusLabel: 'Selesai',
          progress: 100,
          diajukanSendiri: false,
        }),
      ],
      draf: 1,
      canSubmit: true,
    });
    const rows = wrapper.findAll('[data-usulan]');
    expect(rows.map((tr) => tr.attributes('data-usulan'))).toEqual(['5', '4']);
    expect(rows[1].text()).toContain('100% selesai');
    expect(rows[1].text()).toContain('Diajukan oleh Admin Satuan Kerja');
    expect(wrapper.get('[data-section="draf"]').text()).toContain('1 draf usulan');
    expect(rows[0].get('[data-action="lihat"]').attributes('href')).toBe('/pelacakan-status/5');

    await rows[0].get('[data-action="lihat"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('pelacakan-status.show');
  });

  it.each([
    [true, 'Silakan lakukan Pengajuan Usulan terlebih dahulu.'],
    [false, 'Belum ada usulan yang diajukan Admin Satuan Kerja untuk Anda.'],
  ] as const)('PRD 5.4 empty state when canSubmit is %s', async (canSubmit, text) => {
    const { wrapper } = await openList({ data: [], draf: 0, canSubmit });
    const card = wrapper.get('[data-section="pelacakan-pegawai"]');
    expect(card.text().replace(/\s+/g, ' ')).toContain(text);
    expect(card.find('a[href="/pengajuan"]').exists()).toBe(canSubmit);
    expect(wrapper.find('[data-section="draf"]').exists()).toBe(false);
  });

  it('shows dates in Asia/Jakarta', () => {
    expect(formatDateTime('2026-12-31T17:30:00.000Z')).toBe('01 Jan 2027 00:30');
  });
});
