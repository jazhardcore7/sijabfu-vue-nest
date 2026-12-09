import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { vi } from 'vitest';
import { createMemoryHistory, type Router } from 'vue-router';
import { forgetCsrfToken } from '../api/http';
import App from '../App.vue';
import { createAppRouter } from '../router';
import type { AuthUser } from '../stores/auth';

// jsdom has no scrolling and no modal dialogs
window.scrollTo = () => {};
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

/** Users as returned by GET /api/auth/me for each actor of PRD 3.3. */
const user = (
  role: AuthUser['role'],
  roleLabel: string,
  submitDenied: string | null = 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.',
): AuthUser => ({
  id: 1,
  nip: '900000000000000001',
  name: 'Nama Panjang Sekali',
  role,
  roleLabel,
  canSubmitUsulan: submitDenied === null,
  submitDenied,
});

export const ACTORS = {
  pegawai_pusat: user('pegawai', 'Pegawai', null),
  pegawai_daerah: user('pegawai', 'Pegawai', 'Pesan pegawai daerah'),
  pegawai_tanpa_satker: user('pegawai', 'Pegawai', 'Pesan tanpa satker'),
  admin_satker: user('admin_satker', 'Admin Satuan Kerja Provinsi'),
  tim_jf: user('tim_jf', 'Tim Pembinaan JF'),
  super_admin: user('super_admin', 'Super Admin'),
  pimpinan: user('pimpinan', 'Pimpinan'),
};

export interface FakeResponse {
  status?: number;
  body: object;
}

/** Answers fetch by "METHOD path"; `me` decides who is signed in. */
export function fakeApi(
  me: () => AuthUser | FakeResponse | null,
  handlers: Record<string, (init?: RequestInit) => FakeResponse> = {},
) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const path = url.split('?')[0];
    const handler = handlers[`${init?.method ?? 'GET'} ${path}`];
    let result: FakeResponse;
    if (handler) {
      result = handler(init);
    } else if (path === '/api/auth/me') {
      const current = me();
      if (!current) result = { status: 401, body: { message: 'Sesi Anda telah berakhir.' } };
      else result = 'body' in current ? current : { body: { user: current } };
    } else if (path === '/api/auth/config') {
      result = { body: { localEnabled: true } };
    } else if (path === '/api/auth/csrf') {
      result = { body: { csrfToken: 'token-uji' } };
    } else {
      result = { status: 404, body: { message: `Tidak ada: ${url}` } };
    }
    return Promise.resolve(
      new Response(JSON.stringify(result.body), { status: result.status ?? 200 }),
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Mounts the whole app at a path, with the real router and stores. */
export async function openApp(path: string): Promise<{ wrapper: VueWrapper; router: Router }> {
  forgetCsrfToken();
  const pinia = createPinia();
  setActivePinia(pinia);
  const router = createAppRouter(createMemoryHistory());
  await router.push(path);
  const wrapper = mount(App, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  });
  await flushPromises();
  return { wrapper, router };
}
