import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OwnUsulanItem, PegawaiListData, SatkerFormData } from '../api/satker';
import type { StatusKey, TrackerData } from '../api/usulan';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const META = { page: 1, perPage: 15, total: 2 };
const STATUS = [
  { value: 'draf', label: 'Draf' },
  { value: 'verifikasi', label: 'Verifikasi' },
];

const item = (data: Partial<OwnUsulanItem> = {}): OwnUsulanItem => ({
  id: 5,
  statusKey: 'verifikasi',
  statusLabel: 'Verifikasi',
  namaLengkap: 'Ana',
  nip: '123',
  satuanKerja: 'BPS Uji',
  jabatanFungsional: 'Statistisi',
  jenisUsulan: 'Inpassing',
  editable: false,
  ...data,
});

const form = (
  id: number | null,
  statusKey: StatusKey | null = null,
  data: Partial<SatkerFormData> = {},
): SatkerFormData => ({
  id,
  pegawaiId: 9,
  usulan:
    id === null
      ? null
      : {
          statusKey,
          statusLabel: String(statusKey),
          catatan: null,
          namaLengkap: 'Ana',
          jabatanFungsional: 'Statistisi',
          jenisUsulan: 'Inpassing',
        },
  form: {
    nomorSurat: '001',
    halSurat: 'Uji',
    satuanKerja: 'BPS Uji',
    jabatanFungsional: 'Statistisi',
    jenisUsulan: 'Inpassing',
  },
  identity: { name: 'Ana', nip: '123', email: 'ana@example.test', jabatan: null },
  berkas: [{ key: 'skp', label: 'SKP', file: null }],
  jabatanFungsionalList: ['Statistisi'],
  jenisUsulanList: ['Inpassing'],
  maxMb: 5,
  ...data,
});

const pegawaiList = (data: Partial<PegawaiListData> = {}): PegawaiListData => ({
  data: [
    {
      id: 9,
      name: 'Ana',
      nip: '123',
      jabatan: null,
      unitKerja: 'BPS Uji',
      satkerLabel: 'Kabupaten/Kota',
      satkerKode: '3273',
      activeCount: 0,
    },
    {
      id: 10,
      name: 'Beni',
      nip: '456',
      jabatan: 'Statistisi',
      unitKerja: null,
      satkerLabel: 'Provinsi',
      satkerKode: null,
      activeCount: 2,
    },
  ],
  meta: META,
  provinsi: 'Jawa Barat',
  ...data,
});

/** Opens a page as Admin Satker; the lists always answer. */
async function open(path: string, handlers: Record<string, () => FakeResponse> = {}) {
  const fetchMock = fakeApi(() => ACTORS.admin_satker, {
    'GET /api/satker/usulan': () => ({
      body: { data: [item()], meta: META, filters: { status: STATUS } },
    }),
    'GET /api/satker/pegawai': () => ({ body: pegawaiList() }),
    ...handlers,
  });
  const gets = () =>
    fetchMock.mock.calls.filter(([, init]) => !init?.method).map(([url]) => String(url));
  const posts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([url, init]) => ({ url, body: init?.body as FormData }));
  return { ...(await openApp(path)), gets, posts };
}
async function click(wrapper: VueWrapper, action: string) {
  await wrapper.get(`[data-action="${action}"]`).trigger('click');
  await flushPromises();
}

describe('Admin Satker lists', () => {
  it('FR-SATKER-14 own proposals: "Ubah" or "Lihat", status filter with draft', async () => {
    const draft = item({ id: 6, statusKey: null, statusLabel: 'Draf', editable: true });
    const { wrapper, router, gets } = await open('/satker/pengajuan?status=draf', {
      'GET /api/satker/usulan': () => ({
        body: {
          data: [draft, item()],
          meta: { ...META, total: 16 },
          filters: { status: STATUS },
        },
      }),
    });
    expect(gets().at(-1)).toBe('/api/satker/usulan?status=draf');
    const links = wrapper.findAll('tbody a').map((a) => [a.text(), a.attributes('href')]);
    expect(links).toEqual([
      ['Ubah', '/satker/pengajuan/6'],
      ['Lihat', '/satker/pengajuan/5'],
    ]);
    expect(wrapper.get<HTMLSelectElement>('#usulan-status').element.value).toBe('draf');
    expect(wrapper.find('#usulan-satker').exists()).toBe(false);
    expect(wrapper.get('.pagination').text()).toContain('Menampilkan 1–15 dari 16 usulan');

    await wrapper.get('#usulan-q').setValue('ana');
    await wrapper.get('[role="search"]').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/satker/pengajuan?q=ana&status=draf');
  });

  it('FR-SATKER-14 says how to start when there is no proposal', async () => {
    const { wrapper } = await open('/satker/pengajuan', {
      'GET /api/satker/usulan': () => ({
        body: { data: [], meta: { ...META, total: 0 }, filters: { status: STATUS } },
      }),
    });
    expect(wrapper.get('.empty-state').text()).toContain('Belum ada usulan.');
    expect(wrapper.get('.empty-state a').attributes('href')).toBe(
      '/satker/pengajuan/pilih-pegawai',
    );
  });

  it('FR-SATKER-8, FR-SATKER-9 picker: every pegawai can be picked, with the open count', async () => {
    const { wrapper } = await open('/satker/pengajuan/pilih-pegawai', {
      'GET /api/satker/pegawai': () => ({ body: pegawaiList({ meta: { ...META, total: 16 } }) }),
    });
    expect(wrapper.get('.page-header-desc').text()).toContain('di Provinsi Jawa Barat.');
    const free = wrapper.get('[data-pegawai="9"]');
    expect(free.text()).toContain('BPS Uji (Kabupaten/Kota 3273)');
    expect(free.get('a').attributes('href')).toBe('/satker/pengajuan/baru/9');
    expect(free.find('[data-section="usulan-aktif"]').exists()).toBe(false);
    const busy = wrapper.get('[data-pegawai="10"]');
    expect(busy.get('[data-section="usulan-aktif"]').text()).toBe('2 usulan aktif');
    expect(busy.get('a').attributes('href')).toBe('/satker/pengajuan/baru/10');
    expect(wrapper.find('#pegawai-status').exists()).toBe(false);
    expect(wrapper.get('.pagination').text()).toContain('dari 16 pegawai');
  });

  it('FR-SATKER-8 picker warns an Admin without a province', async () => {
    const { wrapper } = await open('/satker/pengajuan/pilih-pegawai', {
      'GET /api/satker/pegawai': () => ({ body: pegawaiList({ data: [], provinsi: null }) }),
    });
    expect(wrapper.get('[data-section="provinsi-kosong"]').text()).toBe(
      'Provinsi akun Anda belum diisi. Hubungi Super Admin.',
    );
    expect(wrapper.get('.empty-state').text()).toContain('Tidak ada pegawai dalam cakupan Anda.');
  });

  it('FR-SATKER-14 tracker list shows progress and the date sent', async () => {
    const row = { ...item(), progress: 25, submittedAt: '2026-12-02T20:00:00.000Z' };
    const { wrapper } = await open('/satker/pelacakan', {
      'GET /api/satker/pelacakan': () => ({
        body: { data: [row], meta: META, filters: { status: STATUS } },
      }),
    });
    const text = wrapper.get('[data-usulan="5"]').text();
    expect(text).toContain('25% selesai');
    expect(text).toContain('03 Des 2026');
    expect(wrapper.get('[data-usulan="5"] a').attributes('href')).toBe('/satker/pelacakan/5');
  });
});

describe('Admin Satker form', () => {
  const NEW = '/satker/pengajuan/baru/9';
  const getNew = { 'GET /api/satker/pegawai/9': () => ({ body: form(null) }) };

  it('FR-SATKER-8 the first "Simpan" creates the draft and opens it', async () => {
    const { wrapper, router, posts } = await open(NEW, {
      ...getNew,
      'POST /api/satker/usulan': () => ({ body: { id: 5, message: 'Tersimpan' } }),
      'GET /api/satker/usulan/5': () => ({ body: form(5) }),
    });
    expect(wrapper.get('h1').text()).toBe('Pengajuan Usulan: Ana');
    expect(wrapper.get<HTMLInputElement>('#fu-nip').element.value).toBe('123');
    await click(wrapper, 'simpan');

    expect(posts()).toHaveLength(1);
    expect(Object.fromEntries(posts()[0].body)).toMatchObject({ aksi: 'simpan', pegawaiId: '9' });
    expect(router.currentRoute.value.path).toBe('/satker/pengajuan/5');
    expect(wrapper.get('.alert--success').text()).toBe('Tersimpan');
  });

  it('FR-SATKER-8 "Kirim" on a new form saves, sends and opens the list', async () => {
    const { wrapper, router, posts } = await open(NEW, {
      ...getNew,
      'POST /api/satker/usulan': () => ({ body: { id: 5, message: 'Tersimpan' } }),
      'POST /api/satker/usulan/5': () => ({ body: { id: 5, message: 'Terkirim' } }),
    });
    await click(wrapper, 'kirim-usulan');
    expect(posts().map(({ url, body }) => [url, body.get('aksi')])).toEqual([
      ['/api/satker/usulan', 'simpan'],
      ['/api/satker/usulan/5', 'kirim'],
    ]);
    expect(router.currentRoute.value.name).toBe('satker.pengajuan.index');
    expect(wrapper.get('.alert--success').text()).toBe('Terkirim');
  });

  it('FR-SATKER-8 a refused "Kirim" on a new form opens the saved draft with the reason', async () => {
    const { wrapper, router } = await open(NEW, {
      ...getNew,
      'POST /api/satker/usulan': () => ({ body: { id: 5, message: 'Tersimpan' } }),
      'POST /api/satker/usulan/5': () => ({ status: 422, body: { message: 'Belum lengkap' } }),
      'POST /api/satker/pegawai/9/sinkron': () => ({
        body: { ok: true, message: 'Sinkron', unitKerja: null, outOfScope: false },
      }),
      'GET /api/satker/usulan/5': () => ({ body: form(5) }),
    });
    await click(wrapper, 'kirim-usulan');
    expect(router.currentRoute.value.path).toBe('/satker/pengajuan/5');
    expect(wrapper.get('.alert--error').text()).toBe('Belum lengkap');

    // The next result replaces it
    await click(wrapper, 'sinkron-simpeg');
    expect(wrapper.findAll('.alert').map((alert) => alert.text())).toEqual(['Sinkron']);
  });

  it('FR-SATKER-9 goes back to the picker when the proposal is refused', async () => {
    const aktif = {
      status: 422,
      body: {
        message:
          'Pegawai ini sudah memiliki usulan aktif untuk jabatan fungsional dan jenis usulan yang sama.',
      },
    };
    const direct = await open(NEW, { 'GET /api/satker/pegawai/9': () => aktif });
    expect(direct.router.currentRoute.value.name).toBe('satker.pengajuan.pilih-pegawai');
    expect(direct.wrapper.get('.alert--error').text()).toBe(aktif.body.message);
    direct.wrapper.unmount();

    // Another Admin was faster
    let current: FakeResponse = { body: form(null) };
    const late = await open(NEW, {
      'GET /api/satker/pegawai/9': () => current,
      'POST /api/satker/usulan': () => (current = aktif),
    });
    await click(late.wrapper, 'simpan');
    expect(late.router.currentRoute.value.name).toBe('satker.pengajuan.pilih-pegawai');
    expect(late.wrapper.get('.alert--error').text()).toBe(aktif.body.message);
  });

  it('FR-SATKER-10 syncs the pegawai, and goes to the picker when out of scope', async () => {
    let outOfScope = false;
    const { wrapper, router, posts } = await open('/satker/pengajuan/5', {
      'GET /api/satker/usulan/5': () => ({ body: form(5) }),
      'POST /api/satker/pegawai/9/sinkron': () => ({
        body: {
          ok: true,
          message: outOfScope ? 'Pindah' : 'Sinkron',
          unitKerja: 'Baru',
          outOfScope,
        },
      }),
    });
    await click(wrapper, 'sinkron-simpeg');
    expect(wrapper.get('.alert--success').text()).toBe('Sinkron');
    expect(wrapper.get<HTMLInputElement>('#satuanKerja').element.value).toBe('Baru');

    outOfScope = true;
    await click(wrapper, 'sinkron-simpeg');
    expect(posts()).toHaveLength(2);
    expect(router.currentRoute.value.name).toBe('satker.pengajuan.pilih-pegawai');
    expect(wrapper.get('.alert--warning').text()).toBe('Pindah');
  });

  it('FR-SATKER-11 "Kirim Ulang" of an own proposal opens the list', async () => {
    const { wrapper, router, posts } = await open('/satker/pengajuan/5', {
      'GET /api/satker/usulan/5': () => ({ body: form(5, 'perbaikan') }),
      'POST /api/satker/usulan/5/kirim-ulang': () => ({ body: { message: 'Terkirim ulang' } }),
    });
    await click(wrapper, 'kirim-ulang');
    expect(posts().map(({ url }) => url)).toEqual(['/api/satker/usulan/5/kirim-ulang']);
    expect(router.currentRoute.value.name).toBe('satker.pengajuan.index');
    expect(wrapper.get('.alert--success').text()).toBe('Terkirim ulang');
  });

  it('FR-SATKER-12 is read-only while in process, with a link to its tracker', async () => {
    const { wrapper } = await open('/satker/pengajuan/5', {
      'GET /api/satker/usulan/5': () => ({ body: form(5, 'verifikasi', { form: null }) }),
    });
    expect(wrapper.find('#formPengajuan').exists()).toBe(false);
    expect(wrapper.get('[data-section="usulan-diproses"] a').attributes('href')).toBe(
      '/satker/pelacakan/5',
    );
  });

  it('FR-SATKER-12 shows the 403 and 404 pages for proposals it may not open', async () => {
    const refused = await open('/satker/pengajuan/5', {
      'GET /api/satker/usulan/5': () => ({ status: 403, body: { message: 'Bukan pengaju' } }),
    });
    expect(refused.wrapper.get('.empty-state').text()).toContain('Bukan pengaju');
    refused.wrapper.unmount();

    const draft = await open('/satker/pelacakan/5', {
      'GET /api/satker/pelacakan/5': () => ({ status: 404, body: { message: 'x' } }),
    });
    expect(draft.wrapper.get('.empty-state-title').text()).toContain('404');
  });
});

describe('Admin Satker tracker', () => {
  const detail = (statusKey: StatusKey): TrackerData => ({
    usulan: {
      id: 5,
      statusKey,
      statusLabel: statusKey,
      hasilVerifikasi: 'tms',
      catatan: 'Lengkapi SKP',
      namaLengkap: 'Ana',
      nip: '123',
      email: 'ana@example.test',
      jabatanFungsional: 'Statistisi',
      jenisUsulan: 'Inpassing',
      satuanKerja: 'BPS Uji',
      nomorSurat: '001',
      halSurat: 'Uji',
      submittedAt: '2026-12-02T20:00:00.000Z',
      diajukanOleh: 'Admin Jabar (Admin Satuan Kerja Provinsi)',
    },
    progress: 0,
    stages: [],
    flaggedBerkas: [],
    surat: null,
    sertifikat: null,
    logs: [],
  });

  it.each<[StatusKey, boolean]>([
    ['perbaikan', true],
    ['verifikasi', false],
  ])('FR-SATKER-14 detail in %s: link to fix it %s', async (statusKey, canFix) => {
    const { wrapper } = await open('/satker/pelacakan/5', {
      'GET /api/satker/pelacakan/5': () => ({ body: detail(statusKey) }),
    });
    expect(wrapper.get('h1').text()).toBe('Pelacakan Status: Ana');
    const link = wrapper.find('[data-action="perbaiki"]');
    expect(link.exists()).toBe(canFix);
    if (canFix) expect(link.attributes('href')).toBe('/satker/pengajuan/5');
  });
});
