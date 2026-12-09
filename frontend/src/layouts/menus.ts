import type { IconName } from '../components/icons';
import type { AuthUser, Role } from '../stores/auth';

export interface MenuItem {
  label: string;
  /** Vue Router route name; the names follow the Laravel app. */
  route: string;
  icon: IconName;
}

/** Menus per role, with the exact labels of PRD 3.3 (FR-DASH-2). */
const MENUS: Record<Role, MenuItem[]> = {
  pegawai: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dashboard' },
    { label: 'Pengajuan Usulan', route: 'pengajuan', icon: 'file-plus' },
    { label: 'Pelacakan Status', route: 'pelacakan-status', icon: 'activity' },
    { label: 'Pelaporan Angka Kredit', route: 'angka-kredit', icon: 'clipboard-check' },
    { label: 'Regulasi', route: 'regulasi', icon: 'book' },
    { label: 'Tim Kerja', route: 'tim-kerja', icon: 'users' },
    { label: 'Chat Box', route: 'chat.index', icon: 'message' },
  ],
  // Stage 2B: Tim Kerja has no menu item (the page stays)
  admin_satker: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dashboard' },
    { label: 'Pengajuan Usulan', route: 'satker.pengajuan.index', icon: 'file-plus' },
    { label: 'Pelacakan Status', route: 'satker.pelacakan.index', icon: 'activity' },
    {
      label: 'Pelaporan Angka Kredit',
      route: 'satker.angka-kredit.index',
      icon: 'clipboard-check',
    },
    { label: 'Regulasi', route: 'regulasi', icon: 'book' },
    { label: 'Chat Box', route: 'chat.index', icon: 'message' },
  ],
  // Verifikasi has no menu item: it opens from the dashboard and from Monitoring
  tim_jf: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dashboard' },
    { label: 'Monitoring Progress UKOM', route: 'monitoring.index', icon: 'bar-chart' },
    { label: 'Pelaporan Angka Kredit', route: 'laporan-ak.index', icon: 'clipboard-check' },
    { label: 'Tabulasi', route: 'tabulasi', icon: 'table' },
    { label: 'Regulasi', route: 'admin.regulasi.index', icon: 'book' },
    { label: 'Chat Box', route: 'messenger.index', icon: 'message' },
  ],
  // Stage 3. Verifikasi and the reports of angka kredit open from the dashboard, not the menu
  super_admin: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dashboard' },
    { label: 'Monitoring Progress UKOM', route: 'monitoring.index', icon: 'bar-chart' },
    { label: 'Tabulasi', route: 'tabulasi', icon: 'table' },
    { label: 'Regulasi', route: 'admin.regulasi.index', icon: 'book' },
    { label: 'Daftar User', route: 'admin.users', icon: 'user-cog' },
  ],
  // Stage 3: read-only
  pimpinan: [
    { label: 'Dashboard', route: 'dashboard', icon: 'dashboard' },
    { label: 'Monitoring Progress UKOM', route: 'monitoring.index', icon: 'bar-chart' },
    { label: 'Tabulasi', route: 'tabulasi', icon: 'table' },
    { label: 'Regulasi', route: 'regulasi', icon: 'book' },
  ],
};

export function menuFor(user: AuthUser): MenuItem[] {
  return MENUS[user.role].filter((item) => item.route !== 'pengajuan' || user.canSubmitUsulan);
}
