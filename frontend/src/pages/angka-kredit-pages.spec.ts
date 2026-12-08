import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AngkaKreditData, LaporanAngkaKredit } from '../api/angka-kredit';
import type { AuthUser } from '../stores/auth';
import { ACTORS, fakeApi, openApp, type FakeResponse } from '../test/app';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const laporan = (tahun: number): LaporanAngkaKredit => ({
  tahun,
  angkaKredit: 50.25,
  buktiName: `bukti-${tahun}.pdf`,
  catatan: null,
  status: 'terkirim',
  submittedAt: `${tahun}-11-10T02:00:00.000Z`,
});

const data = (part: Partial<AngkaKreditData> = {}): AngkaKreditData => ({
  angkaKredit: { nilai: 62.5, syncedAt: '2026-12-02T00:00:00.000Z' },
  tahun: 2026,
  laporanTahunIni: null,
  riwayat: [laporan(2025)],
  maxMb: 5,
  ...part,
});

async function open(
  user: AuthUser,
  handlers: Record<string, (init?: RequestInit) => FakeResponse> = {},
) {
  const fetchMock = fakeApi(() => user, handlers);
  const posts = () =>
    fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([url, init]) => ({
        url,
        body: init?.body,
      }));
  return { ...(await openApp('/pelaporan-angka-kredit')), posts };
}

async function click(wrapper: VueWrapper, selector: string) {
  await wrapper.get(selector).trigger('click');
  await flushPromises();
}

function chooseFile(wrapper: VueWrapper, file: File) {
  const input = wrapper.get<HTMLInputElement>('#ak-bukti');
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  return input.trigger('change');
}

describe('Pelaporan Angka Kredit', () => {
  it.each(['pegawai_pusat', 'pegawai_daerah'] as const)(
    'shows the angka kredit, the form and the history to a %s',
    async (actor) => {
      const { wrapper } = await open(ACTORS[actor], {
        'GET /api/angka-kredit': () => ({ body: data() }),
      });
      expect(wrapper.get('[data-menu-route="angka-kredit"]').classes()).toContain('active');
      expect(wrapper.get('[data-angka-kredit]').text()).toBe('62,5');
      expect(wrapper.get('[data-section="angka-kredit"]').text()).toContain(
        'Terakhir diperbarui: 02 Des 2026 07:00',
      );
      expect(wrapper.get('[data-section="laporan-tahun-ini"]').text()).toContain(
        'Laporan Tahun 2026',
      );
      expect(wrapper.find('[data-form="laporan-angka-kredit"]').exists()).toBe(true);
      const row = wrapper.get('[data-tahun="2025"]');
      expect(row.text()).toContain('50,25');
      expect(row.get('a').attributes('href')).toBe(
        '/api/angka-kredit/laporan/2025/bukti?mode=preview',
      );
    },
  );

  it('syncs from Harmonis and shows the result, or the warning', async () => {
    let nilai = 62.5;
    let ok = true;
    const { wrapper, posts } = await open(ACTORS.pegawai_pusat, {
      'GET /api/angka-kredit': () => ({
        body: data({ angkaKredit: { nilai, syncedAt: '2026-12-08T03:00:00.000Z' } }),
      }),
      'POST /api/angka-kredit/sinkron': () => {
        if (ok) nilai = 70;
        return {
          body: {
            ok,
            message: ok ? 'Angka kredit berhasil disinkronkan dari Harmonis.' : 'Harmonis gagal.',
            angkaKredit: null,
          },
        };
      },
    });
    await click(wrapper, '[data-action="sinkron"]');
    expect(posts().map((p) => p.url)).toEqual(['/api/angka-kredit/sinkron']);
    expect(wrapper.get('[data-section="ak-notice"]').classes()).toContain('alert--success');
    expect(wrapper.get('[data-angka-kredit]').text()).toBe('70');

    ok = false;
    await click(wrapper, '[data-action="sinkron"]');
    const notice = wrapper.get('[data-section="ak-notice"]');
    expect([notice.classes('alert--warning'), notice.text()]).toEqual([true, 'Harmonis gagal.']);
  });

  it('sends the report with the PDF and then shows it as sent', async () => {
    let sent = false;
    const { wrapper, posts } = await open(ACTORS.pegawai_daerah, {
      'GET /api/angka-kredit': () => ({
        body: data({ laporanTahunIni: sent ? { ...laporan(2026), angkaKredit: 62.5 } : null }),
      }),
      'POST /api/angka-kredit/laporan': () => {
        sent = true;
        return { body: { message: 'Laporan angka kredit tahun 2026 berhasil dikirim.' } };
      },
    });
    await chooseFile(wrapper, new File(['%PDF-1.4'], 'bukti.pdf', { type: 'application/pdf' }));
    await wrapper.get('#ak-catatan').setValue('Laporan tahunan');
    await wrapper.get('[data-form="laporan-angka-kredit"]').trigger('submit');
    await flushPromises();

    const [post] = posts();
    expect(post.url).toBe('/api/angka-kredit/laporan');
    const body = post.body as FormData;
    expect((body.get('bukti') as File).name).toBe('bukti.pdf');
    expect(body.get('catatan')).toBe('Laporan tahunan');

    expect(wrapper.get('[data-section="ak-notice"]').text()).toBe(
      'Laporan angka kredit tahun 2026 berhasil dikirim.',
    );
    expect(wrapper.find('[data-form="laporan-angka-kredit"]').exists()).toBe(false);
    const sentCard = wrapper.get('[data-state="terkirim"]');
    expect(sentCard.text()).toContain('Terkirim');
    expect(sentCard.text()).toContain('bukti-2026.pdf');
    expect(sentCard.findAll('a').map((a) => a.attributes('href'))).toEqual([
      '/api/angka-kredit/laporan/2026/bukti?mode=preview',
      '/api/angka-kredit/laporan/2026/bukti?mode=download',
    ]);
  });

  it('shows the field error of the server at the file', async () => {
    const { wrapper } = await open(ACTORS.pegawai_pusat, {
      'GET /api/angka-kredit': () => ({ body: data() }),
      'POST /api/angka-kredit/laporan': () => ({
        status: 422,
        body: {
          message: 'Bukti laporan harus berformat PDF.',
          errors: { bukti: ['Bukti laporan harus berformat PDF.'] },
        },
      }),
    });
    await wrapper.get('[data-form="laporan-angka-kredit"]').trigger('submit');
    await flushPromises();
    expect(wrapper.get('#ak-bukti-error').text()).toBe('Bukti laporan harus berformat PDF.');
    expect(wrapper.get('#ak-bukti').attributes('aria-invalid')).toBe('true');
  });

  it('asks for a sync before the report when there is no angka kredit yet', async () => {
    const { wrapper } = await open(ACTORS.pegawai_tanpa_satker, {
      'GET /api/angka-kredit': () => ({ body: data({ angkaKredit: null, riwayat: [] }) }),
    });
    expect(wrapper.get('[data-section="laporan-tahun-ini"]').text()).toContain(
      'Sinkronkan angka kredit dari Harmonis sebelum mengirim laporan.',
    );
    expect(wrapper.get('[data-action="kirim-laporan"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-section="riwayat-laporan"]').text()).toContain('Belum ada laporan');
  });

  it('is not a page of other roles', async () => {
    for (const actor of ['admin_satker', 'tim_jf', 'super_admin'] as const) {
      const { wrapper, router } = await open(ACTORS[actor]);
      expect(router.currentRoute.value.name).toBe('forbidden');
      expect(wrapper.find('[data-menu-route="angka-kredit"]').exists()).toBe(false);
      wrapper.unmount();
    }
  });
});
