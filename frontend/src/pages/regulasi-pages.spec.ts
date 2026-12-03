import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AdminRegulasiData, RegulasiData, RegulasiItem } from '../api/regulasi';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const KATEGORI = ['Peraturan Kepala BPS', 'Peraturan MenPAN-RB', 'Peraturan BKN'];

const item = (data: Partial<RegulasiItem> = {}): RegulasiItem => ({
  id: 7,
  judul: 'Pedoman <b>Uji</b>',
  kategori: KATEGORI[0],
  nomor: 'Perka BPS No. 1 Tahun 2026',
  tahun: 2026,
  hasFile: true,
  ...data,
});
const GROUPS: RegulasiData = {
  data: [
    { kategori: KATEGORI[0], items: [item()] },
    { kategori: KATEGORI[1], items: [item({ id: 8, kategori: KATEGORI[1], hasFile: false })] },
    { kategori: KATEGORI[2], items: [] },
  ],
};
const ADMIN: AdminRegulasiData = {
  data: [item(), item({ id: 8, nomor: 'Nomor 8', kategori: KATEGORI[1], hasFile: false })],
  meta: { page: 1, perPage: 15, total: 2 },
  form: { kategori: KATEGORI, tahunMin: 1945, tahunMax: 2027, maxMb: 10 },
};

async function open(
  path: string,
  user: AuthUser = ACTORS.tim_jf,
  handlers: Record<string, (init?: RequestInit) => FakeResponse> = {},
) {
  const fetchMock = fakeApi(() => user, {
    'GET /api/regulasi': () => ({ body: GROUPS }),
    'GET /api/admin/regulasi': () => ({ body: ADMIN }),
    ...handlers,
  });
  const requests = () =>
    fetchMock.mock.calls
      .map(([url, init]) => ({ method: init?.method ?? 'GET', url, body: init?.body }))
      .filter(({ url }) => !url.startsWith('/api/auth/') && url !== '/api/chat/unread-count');
  const changes = () => requests().filter(({ method }) => method !== 'GET');
  return { ...(await openApp(path)), requests, changes };
}
async function click(wrapper: VueWrapper, selector: string) {
  await wrapper.get(selector).trigger('click');
  await flushPromises();
}
async function submit(wrapper: VueWrapper, form: string) {
  await wrapper.get(form).trigger('submit');
  await flushPromises();
}
async function choose(wrapper: VueWrapper, selector: string, file: File) {
  const input = wrapper.get<HTMLInputElement>(selector);
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  await input.trigger('change');
}
const pdf = () => new File(['%PDF-1.4'], 'peraturan.pdf', { type: 'application/pdf' });
const groupNames = (wrapper: VueWrapper) =>
  wrapper.findAll('.regulasi-group').map((group) => group.attributes('data-kategori'));

describe('Regulasi', () => {
  it('FR-REG-1, FR-REG-3 shows the categories in order with files or "File belum tersedia"', async () => {
    const { wrapper } = await open('/regulasi', ACTORS.pegawai_daerah);
    expect(groupNames(wrapper)).toEqual(KATEGORI);
    expect(wrapper.findAll('.group-count').map((count) => count.text())).toEqual([
      '1 peraturan',
      '1 peraturan',
      '0 peraturan',
    ]);
    expect(wrapper.get('.disclaimer-box').text()).toContain('bersifat informatif');
    expect(wrapper.get('.empty-state').text()).toBe('Belum ada peraturan.');

    const row = wrapper.get('[data-regulasi="7"]');
    expect(row.text()).toContain('Pedoman <b>Uji</b>');
    expect(row.get('[data-action="preview-regulasi"]').attributes('href')).toBe(
      '/api/regulasi/7/file?mode=preview',
    );
    expect(row.get('[data-action="download-regulasi"]').attributes('href')).toBe(
      '/api/regulasi/7/file?mode=download',
    );
    const seeded = wrapper.get('[data-regulasi="8"]');
    expect(seeded.text()).toContain('File belum tersedia');
    expect(seeded.find('a').exists()).toBe(false);
  });

  it('FR-REG-2 shows "Kelola Regulasi" to staff only', async () => {
    for (const [actor, user] of Object.entries(ACTORS)) {
      const { wrapper } = await open('/regulasi', user);
      const staff = actor === 'tim_jf' || actor === 'super_admin';
      expect([actor, wrapper.find('[data-action="kelola-regulasi"]').exists()]).toEqual([
        actor,
        staff,
      ]);
      wrapper.unmount();
    }
  });

  it('FR-REG-1 filters by category in the address, without asking the API again', async () => {
    const { wrapper, router, requests } = await open('/regulasi?kategori=Peraturan+BKN&q=jf');
    const pressed = () => wrapper.get('.filter-btn[aria-pressed="true"]').text();
    expect(groupNames(wrapper)).toEqual(['Peraturan BKN']);
    expect(pressed()).toBe('Peraturan BKN');
    expect(wrapper.get('.empty-state').text()).toBe('Belum ada peraturan yang sesuai pencarian.');

    await click(wrapper, '.filter-btn:nth-child(3)');
    expect(router.currentRoute.value.query).toEqual({ q: 'jf', kategori: 'Peraturan MenPAN-RB' });
    expect(groupNames(wrapper)).toEqual(['Peraturan MenPAN-RB']);
    await click(wrapper, '.filter-btn:nth-child(1)');
    expect(router.currentRoute.value.query).toEqual({ q: 'jf' });
    expect(groupNames(wrapper)).toEqual(KATEGORI);
    expect(requests().map(({ url }) => url)).toEqual(['/api/regulasi?q=jf']);

    await router.push('/regulasi?kategori=lain');
    await flushPromises();
    expect(groupNames(wrapper)).toEqual(KATEGORI);
    expect(pressed()).toBe('Semua');
  });

  it('FR-REG-1 searches with the button, and a moment after typing', async () => {
    const { wrapper, router, requests } = await open('/regulasi?kategori=Peraturan+BKN');
    const last = () => requests().at(-1)?.url;
    vi.useFakeTimers();
    const input = wrapper.get<HTMLInputElement>('#regulasi-q');
    await input.setValue('pra');
    await vi.advanceTimersByTimeAsync(200);
    await input.setValue(' pranata & ');
    await vi.advanceTimersByTimeAsync(200);
    expect(last()).toBe('/api/regulasi');
    await vi.advanceTimersByTimeAsync(200);
    expect(last()).toBe('/api/regulasi?q=pranata+%26');
    expect(requests()).toHaveLength(2);
    expect(input.element.value).toBe(' pranata & ');
    expect(router.currentRoute.value.query).toEqual({
      q: 'pranata &',
      kategori: 'Peraturan BKN',
    });
    vi.useRealTimers();

    await input.setValue('bkn');
    await submit(wrapper, '.regulasi-search');
    expect(last()).toBe('/api/regulasi?q=bkn');

    // The address decides, as with the back button
    await router.push('/regulasi');
    await flushPromises();
    expect(input.element.value).toBe('');
    expect(last()).toBe('/api/regulasi');
  });

  it('FR-REG-1 does not pull the user back who leaves while a search waits', async () => {
    const { wrapper, router } = await open('/regulasi');
    vi.useFakeTimers();
    await wrapper.get('#regulasi-q').setValue('bkn');
    await router.push('/tim-kerja');
    await vi.advanceTimersByTimeAsync(1000);
    expect(router.currentRoute.value.fullPath).toBe('/tim-kerja');
  });

  it('has an error state with a way to try again', async () => {
    let fail = true;
    const { wrapper } = await open('/regulasi', ACTORS.admin_satker, {
      'GET /api/regulasi': () =>
        fail ? { status: 500, body: { message: 'Rusak' } } : { body: GROUPS },
    });
    expect(wrapper.get('.alert--error').text()).toContain('Rusak');
    expect(wrapper.find('.regulasi-group').exists()).toBe(false);
    fail = false;
    await click(wrapper, '[data-action="retry"]');
    expect(groupNames(wrapper)).toEqual(KATEGORI);
  });
});

describe('Kelola Regulasi', () => {
  const notice = (wrapper: VueWrapper, type: string) =>
    wrapper.get(`[data-section="notice-${type}"]`).text();

  it('FR-REG-2 lists the regulations with search and pages', async () => {
    const { wrapper, requests } = await open('/admin/regulasi?q=jf&page=2', ACTORS.super_admin, {
      'GET /api/admin/regulasi': () => ({
        body: { ...ADMIN, meta: { page: 2, perPage: 15, total: 17 } },
      }),
    });
    expect(requests()[0].url).toBe('/api/admin/regulasi?q=jf&page=2');
    expect(wrapper.get('.group-count').text()).toBe('17 peraturan');
    expect(wrapper.get('.pagination').text()).toContain('Menampilkan 16–17 dari 17 peraturan');
    expect(wrapper.get<HTMLInputElement>('#reg-q').element.placeholder).toBe(
      'Cari judul atau nomor peraturan...',
    );
    expect(wrapper.get('[data-regulasi="7"]').text()).toContain('Pedoman <b>Uji</b>');
    expect(wrapper.get('[data-regulasi="8"]').text()).toContain('File belum tersedia');
  });

  it('FR-REG-2 uploads once, empties the form and shows the whole list', async () => {
    const { wrapper, router, changes } = await open('/admin/regulasi?q=jf', ACTORS.tim_jf, {
      'POST /api/admin/regulasi': () => ({ body: { message: 'Regulasi berhasil diunggah.' } }),
    });
    expect(wrapper.get<HTMLInputElement>('#reg-baru-tahun').element.value).toBe('2026');
    await wrapper.get('#reg-baru-judul').setValue('Judul');
    await wrapper.get('#reg-baru-nomor').setValue('Nomor');
    await wrapper.get('#reg-baru-kategori').setValue(KATEGORI[2]);
    await choose(wrapper, '#reg-baru-file', pdf());
    void wrapper.get('#reg-baru').trigger('submit');
    await submit(wrapper, '#reg-baru');

    expect(changes()).toHaveLength(1);
    const body = changes()[0].body as FormData;
    expect([...body.keys()].sort()).toEqual(['file', 'judul', 'kategori', 'nomor', 'tahun']);
    expect([body.get('judul'), body.get('tahun'), body.get('kategori')]).toEqual([
      'Judul',
      '2026',
      KATEGORI[2],
    ]);
    expect((body.get('file') as File).name).toBe('peraturan.pdf');
    expect(notice(wrapper, 'success')).toBe('Regulasi berhasil diunggah.');
    expect(wrapper.get<HTMLInputElement>('#reg-baru-judul').element.value).toBe('');
    expect(router.currentRoute.value.fullPath).toBe('/admin/regulasi');
    expect(document.activeElement?.className).toContain('reg-alerts');
  });

  it('FR-REG-2 keeps the edit dialog and its input when the server refuses', async () => {
    let answer: FakeResponse = {
      status: 422,
      body: { message: 'x', errors: { file: ['File regulasi harus berformat PDF.'] } },
    };
    const { wrapper, changes, requests } = await open('/admin/regulasi?page=1', ACTORS.tim_jf, {
      'PUT /api/admin/regulasi/7': () => answer,
    });
    await click(wrapper, '[data-regulasi="7"] [data-action="edit-regulasi"]');
    const dialog = wrapper.get<HTMLDialogElement>('dialog.modal--wide');
    const judul = () => wrapper.get<HTMLInputElement>('#reg-edit-judul');
    expect(dialog.element.open).toBe(true);
    expect(judul().element.value).toBe('Pedoman <b>Uji</b>');

    await judul().setValue('Judul Diubah');
    await submit(wrapper, '#reg-edit');
    expect(wrapper.get('#reg-edit-file-error').text()).toBe('File regulasi harus berformat PDF.');
    expect(document.activeElement?.id).toBe('reg-edit-file');

    answer = { status: 429, body: { message: 'Terlalu banyak unggahan.' } };
    await submit(wrapper, '#reg-edit');
    expect(dialog.get('.alert--error').text()).toBe('Terlalu banyak unggahan.');
    expect([dialog.element.open, judul().element.value]).toEqual([true, 'Judul Diubah']);

    answer = { body: { message: 'Regulasi berhasil diperbarui.' } };
    await submit(wrapper, '#reg-edit');
    expect(dialog.element.open).toBe(false);
    expect(notice(wrapper, 'success')).toBe('Regulasi berhasil diperbarui.');
    expect((changes().at(-1)?.body as FormData).has('file')).toBe(false);
    expect(requests().at(-1)?.url).toBe('/api/admin/regulasi?page=1');

    // Opened again, it shows the stored values
    await click(wrapper, '[data-regulasi="7"] [data-action="edit-regulasi"]');
    expect(judul().element.value).toBe('Pedoman <b>Uji</b>');
  });

  it('FR-REG-2 deletes only after the confirmation', async () => {
    const { wrapper, changes } = await open('/admin/regulasi', ACTORS.tim_jf, {
      'DELETE /api/admin/regulasi/8': () => ({ body: { message: 'Regulasi berhasil dihapus.' } }),
    });
    await click(wrapper, '[data-regulasi="8"] [data-action="hapus-regulasi"]');
    const dialog = wrapper.get<HTMLDialogElement>('dialog:not(.modal--wide)');
    expect(dialog.element.open).toBe(true);
    expect(dialog.get('.modal-header').text()).toBe('Hapus peraturan Nomor 8?');
    await dialog.get('.btn--secondary').trigger('click');
    expect(dialog.element.open).toBe(false);
    expect(changes()).toHaveLength(0);

    await click(wrapper, '[data-regulasi="8"] [data-action="hapus-regulasi"]');
    await click(wrapper, '[data-action="konfirmasi-hapus"]');
    expect(changes().map(({ method, url }) => [method, url])).toEqual([
      ['DELETE', '/api/admin/regulasi/8'],
    ]);
    expect(dialog.element.open).toBe(false);
    expect(notice(wrapper, 'success')).toBe('Regulasi berhasil dihapus.');
  });

  it('FR-REG-2 refreshes the list when the regulation was already deleted', async () => {
    const gone = { status: 404, body: { message: 'Halaman tidak ditemukan.' } };
    const { wrapper, requests } = await open('/admin/regulasi', ACTORS.tim_jf, {
      'PUT /api/admin/regulasi/7': () => gone,
      'DELETE /api/admin/regulasi/7': () => gone,
    });
    await click(wrapper, '[data-regulasi="7"] [data-action="edit-regulasi"]');
    await submit(wrapper, '#reg-edit');
    expect(notice(wrapper, 'error')).toBe('Halaman tidak ditemukan.');
    await click(wrapper, '[data-regulasi="7"] [data-action="hapus-regulasi"]');
    await click(wrapper, '[data-action="konfirmasi-hapus"]');
    expect(requests().filter(({ method }) => method === 'GET')).toHaveLength(3);
    expect(wrapper.findAll('dialog[open]')).toHaveLength(0);
  });

  it('FR-REG-2 sends pegawai and Admin Satker to the 403 page', async () => {
    for (const user of [ACTORS.pegawai_pusat, ACTORS.admin_satker]) {
      const { wrapper, router, requests } = await open('/admin/regulasi', user);
      expect(router.currentRoute.value.name).toBe('forbidden');
      expect(requests()).toHaveLength(0);
      wrapper.unmount();
    }
  });
});
