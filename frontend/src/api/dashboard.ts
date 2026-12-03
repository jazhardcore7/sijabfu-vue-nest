import type { NotificationItem } from '../stores/notifications';
import type { PageMeta, UsulanListItem } from './staff';
import type { StatusKey, TrackerData } from './usulan';

export interface ChartBar {
  /** Status key or role, for charts about those. */
  key?: string;
  label: string;
  value: number;
}

export interface PegawaiDashboardData {
  type: 'pegawai';
  usulan:
    | (Pick<TrackerData, 'progress' | 'stages'> &
        Pick<
          TrackerData['usulan'],
          'statusKey' | 'statusLabel' | 'hasilVerifikasi' | 'jenisUsulan' | 'catatan'
        >)
    | null;
  notifications: NotificationItem[];
}

export interface SatkerDashboardData {
  type: 'admin_satker';
  satkerLabel: string;
  provinsi: string | null;
  total: number;
  draf: number;
  perStatus: ChartBar[];
  dalamProses: {
    id: number;
    namaLengkap: string;
    nip: string;
    jenisUsulan: string;
    statusKey: StatusKey | null;
    statusLabel: string;
  }[];
  notifications: NotificationItem[];
}

export interface SsoSyncSummary {
  startedAt: string;
  finishedAt: string | null;
  createdCount: number;
  updatedCount: number;
  failedCount: number;
  error: string | null;
}

export interface StaffDashboardData {
  type: 'staf';
  charts: Record<'status' | 'jenis' | 'bulan', ChartBar[]>;
  usulan: { data: UsulanListItem[]; meta: PageMeta };
  /** Null for Tim JF. */
  superAdmin: { ssoSync: SsoSyncSummary | null; usersPerRole: ChartBar[] } | null;
}

/** GET dashboard: the shape depends on the role. */
export type DashboardData = PegawaiDashboardData | SatkerDashboardData | StaffDashboardData;
