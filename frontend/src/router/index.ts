import type { Component } from 'vue';
import { createRouter, type Router, type RouteRecordRaw, type RouterHistory } from 'vue-router';
import { setUnauthorizedHandler } from '../api/http';
import AppLayout from '../layouts/AppLayout.vue';
import AlurLayananPage from '../pages/AlurLayananPage.vue';
import AngkaKreditPage from '../pages/AngkaKreditPage.vue';
import ChatPage from '../pages/ChatPage.vue';
import DaftarUserPage from '../pages/DaftarUserPage.vue';
import DashboardPage from '../pages/DashboardPage.vue';
import ErrorPage from '../pages/ErrorPage.vue';
import KelolaRegulasiPage from '../pages/KelolaRegulasiPage.vue';
import LaporanAngkaKreditDetailPage from '../pages/LaporanAngkaKreditDetailPage.vue';
import LaporanAngkaKreditPage from '../pages/LaporanAngkaKreditPage.vue';
import LoginPage from '../pages/LoginPage.vue';
import MessengerPage from '../pages/MessengerPage.vue';
import MonitoringPage from '../pages/MonitoringPage.vue';
import PelacakanDetailPage from '../pages/PelacakanDetailPage.vue';
import PelacakanPage from '../pages/PelacakanPage.vue';
import PengajuanBaruPage from '../pages/PengajuanBaruPage.vue';
import PengajuanPage from '../pages/PengajuanPage.vue';
import PengajuanUsulanPage from '../pages/PengajuanUsulanPage.vue';
import PilihPegawaiPage from '../pages/PilihPegawaiPage.vue';
import RegulasiPage from '../pages/RegulasiPage.vue';
import SatkerPelacakanDetailPage from '../pages/SatkerPelacakanDetailPage.vue';
import SatkerPelacakanPage from '../pages/SatkerPelacakanPage.vue';
import SatkerPengajuanPage from '../pages/SatkerPengajuanPage.vue';
import SatkerUsulanBaruPage from '../pages/SatkerUsulanBaruPage.vue';
import SatkerUsulanPage from '../pages/SatkerUsulanPage.vue';
import SsoSimulasiPage from '../pages/SsoSimulasiPage.vue';
import TabulasiPage from '../pages/TabulasiPage.vue';
import TimKerjaPage from '../pages/TimKerjaPage.vue';
import TimKerjaProfilePage from '../pages/TimKerjaProfilePage.vue';
import VerifikasiDetailPage from '../pages/VerifikasiDetailPage.vue';
import VerifikasiPage from '../pages/VerifikasiPage.vue';
import { useAuthStore, type Role } from '../stores/auth';
import { useFlashStore } from '../stores/flash';

declare module 'vue-router' {
  interface RouteMeta {
    title?: string;
    breadcrumb?: string;
    /** Page for guests only: login and the SSO simulation. */
    guest?: boolean;
    /** Roles that may open the page; every signed-in user when missing. */
    roles?: Role[];
  }
}

const STAFF: Role[] = ['tim_jf', 'super_admin'];
/** Stage 3: Pimpinan reads these pages too. */
const BACA: Role[] = [...STAFF, 'pimpinan'];
const ADMIN_SATKER: Role[] = ['admin_satker'];
const VERIFIKASI = 'Verifikasi Berkas Usulan Pegawai';
const portal = (title: string) => `Portal JF BPS RI - ${title}`;

/** The server decides on access; `roles` only avoids useless pages. */
function page(
  path: string,
  name: string,
  breadcrumb: string,
  roles: Role[] | undefined,
  title: string | undefined,
  component: Component,
): RouteRecordRaw {
  return {
    path,
    name,
    component,
    meta: { title: portal(title ?? breadcrumb), breadcrumb, roles },
  };
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: LoginPage,
    meta: { guest: true, title: 'Login - SIGMA JF BPS RI' },
  },
  {
    path: '/sso-simulasi',
    name: 'sso-simulasi',
    component: SsoSimulasiPage,
    meta: { guest: true, title: 'Simulasi SSO (Lokal) - SIGMA JF' },
  },
  {
    path: '/',
    component: AppLayout,
    children: [
      { path: '', redirect: '/dashboard' },
      page('dashboard', 'dashboard', 'Dashboard', undefined, undefined, DashboardPage),
      page('alur-layanan', 'alur-layanan', 'Alur Layanan', undefined, undefined, AlurLayananPage),
      page('pengajuan', 'pengajuan', 'Pengajuan Usulan', ['pegawai'], undefined, PengajuanPage),
      // A pegawai may have many proposals at once (FR-PU-6)
      page(
        'pengajuan/baru',
        'pengajuan.create',
        'Pengajuan Usulan',
        ['pegawai'],
        'Usulan Baru',
        PengajuanBaruPage,
      ),
      page(
        'pengajuan/:id',
        'pengajuan.edit',
        'Pengajuan Usulan',
        ['pegawai'],
        undefined,
        PengajuanUsulanPage,
      ),
      page(
        'pelacakan-status',
        'pelacakan-status',
        'Pelacakan Status',
        ['pegawai'],
        undefined,
        PelacakanPage,
      ),
      page(
        'pelacakan-status/:id',
        'pelacakan-status.show',
        'Pelacakan Status',
        ['pegawai'],
        'Detail Pelacakan Status',
        PelacakanDetailPage,
      ),
      page(
        'pelaporan-angka-kredit',
        'angka-kredit',
        'Pelaporan Angka Kredit',
        ['pegawai'],
        undefined,
        AngkaKreditPage,
      ),
      page(
        'satker/pengajuan',
        'satker.pengajuan.index',
        'Pengajuan Usulan',
        ADMIN_SATKER,
        undefined,
        SatkerPengajuanPage,
      ),
      page(
        'satker/pengajuan/pilih-pegawai',
        'satker.pengajuan.pilih-pegawai',
        'Pengajuan Usulan',
        ADMIN_SATKER,
        'Pilih Pegawai',
        PilihPegawaiPage,
      ),
      page(
        'satker/pengajuan/baru/:pegawaiId',
        'satker.pengajuan.create',
        'Pengajuan Usulan',
        ADMIN_SATKER,
        undefined,
        SatkerUsulanBaruPage,
      ),
      page(
        'satker/pengajuan/:id',
        'satker.pengajuan.edit',
        'Pengajuan Usulan',
        ADMIN_SATKER,
        undefined,
        SatkerUsulanPage,
      ),
      page(
        'satker/pelacakan',
        'satker.pelacakan.index',
        'Pelacakan Status',
        ADMIN_SATKER,
        undefined,
        SatkerPelacakanPage,
      ),
      page(
        'satker/pelacakan/:id',
        'satker.pelacakan.show',
        'Pelacakan Status',
        ADMIN_SATKER,
        undefined,
        SatkerPelacakanDetailPage,
      ),
      page('verifikasi', 'verifikasi.index', VERIFIKASI, STAFF, undefined, VerifikasiPage),
      page('verifikasi/:id', 'verifikasi.show', VERIFIKASI, STAFF, undefined, VerifikasiDetailPage),
      page(
        'monitoring',
        'monitoring.index',
        'Monitoring Progress UKOM',
        BACA,
        undefined,
        MonitoringPage,
      ),
      page(
        'laporan-angka-kredit',
        'laporan-ak.index',
        'Pelaporan Angka Kredit',
        STAFF,
        undefined,
        LaporanAngkaKreditPage,
      ),
      page(
        'laporan-angka-kredit/:id',
        'laporan-ak.show',
        'Pelaporan Angka Kredit',
        STAFF,
        'Detail Laporan Angka Kredit',
        LaporanAngkaKreditDetailPage,
      ),
      page('tabulasi', 'tabulasi', 'Tabulasi', BACA, undefined, TabulasiPage),
      // The same pages, read-only, for the pegawai in the province of an Admin Provinsi
      {
        path: 'satker/angka-kredit',
        name: 'satker.angka-kredit.index',
        component: LaporanAngkaKreditPage,
        props: { satker: true },
        meta: {
          title: portal('Pelaporan Angka Kredit'),
          breadcrumb: 'Pelaporan Angka Kredit',
          roles: ADMIN_SATKER,
        },
      },
      {
        path: 'satker/angka-kredit/:id',
        name: 'satker.angka-kredit.show',
        component: LaporanAngkaKreditDetailPage,
        props: { satker: true },
        meta: {
          title: portal('Detail Laporan Angka Kredit'),
          breadcrumb: 'Pelaporan Angka Kredit',
          roles: ADMIN_SATKER,
        },
      },
      page('regulasi', 'regulasi', 'Regulasi', undefined, undefined, RegulasiPage),
      page(
        'admin/regulasi',
        'admin.regulasi.index',
        'Regulasi',
        STAFF,
        'Kelola Regulasi',
        KelolaRegulasiPage,
      ),
      page('tim-kerja', 'tim-kerja', 'Tim Kerja', undefined, undefined, TimKerjaPage),
      page(
        'tim-kerja/:id',
        'tim-kerja.show',
        'Tim Kerja',
        undefined,
        'Profile Tim Pembinaan',
        TimKerjaProfilePage,
      ),
      page('chat', 'chat.index', 'Chat Box', ['pegawai', 'admin_satker'], undefined, ChatPage),
      // One route, so the thread list stays when another thread is opened
      page(
        'messenger/:threadId?',
        'messenger.index',
        'Chat Box',
        STAFF,
        'Messenger',
        MessengerPage,
      ),
      page('admin/users', 'admin.users', 'Daftar User', ['super_admin'], undefined, DaftarUserPage),
      {
        path: '403',
        name: 'forbidden',
        component: ErrorPage,
        props: { code: 403 },
        meta: { title: portal('403'), breadcrumb: 'Akses ditolak' },
      },
      {
        path: ':path(.*)*',
        name: 'not-found',
        component: ErrorPage,
        props: { code: 404 },
        meta: { title: portal('404'), breadcrumb: 'Halaman tidak ditemukan' },
      },
    ],
  },
];

export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: (to, from, saved) => {
      // Regulasi searches while typing: the search box must not move
      if (to.name === 'regulasi' && from.name === 'regulasi') return false;
      // The staff dashboard pages a table far below the top; 80 px is the sticky navbar
      if (to.name === 'dashboard' && from.name === 'dashboard') {
        return { el: '#daftar-usulan', top: 80 };
      }
      return saved ?? { top: 0 };
    },
  });

  router.beforeEach(async (to) => {
    const auth = useAuthStore();
    try {
      await auth.refresh();
    } catch (error) {
      if (auth.user || to.meta.guest) return true;
      useFlashStore().show('error', error instanceof Error ? error.message : String(error));
      return { name: 'login', query: { redirect: to.fullPath } };
    }

    if (!auth.user) {
      return to.meta.guest ? true : { name: 'login', query: { redirect: to.fullPath } };
    }
    if (to.meta.guest) return { name: 'dashboard' };

    const allowed = !to.meta.roles || to.meta.roles.includes(auth.user.role);
    if (!allowed) return { name: 'forbidden' };
    const pengajuan = ['pengajuan', 'pengajuan.create', 'pengajuan.edit'];
    if (pengajuan.includes(String(to.name)) && auth.user.submitDenied) {
      useFlashStore().show('error', auth.user.submitDenied);
      return { name: 'forbidden' };
    }
    return true;
  });

  router.afterEach((to) => {
    document.title = to.meta.title ?? 'SIGMA JF BPS RI';
  });

  setUnauthorizedHandler((error) => {
    const auth = useAuthStore();
    const wasSignedIn = auth.user !== null;
    auth.user = null;
    // Guests also get a 401 when the router asks who is signed in: no message for them.
    // `errors` is only set for a deactivated account
    if (wasSignedIn || error.errors.nip) useFlashStore().show('error', error.message);
    const current = router.currentRoute.value;
    if (wasSignedIn && !current.meta.guest) {
      void router.push({ name: 'login', query: { redirect: current.fullPath } });
    }
  });

  return router;
}
