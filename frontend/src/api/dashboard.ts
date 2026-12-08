import type { NotificationItem } from '../stores/notifications';
import type { AngkaKreditNilai } from './angka-kredit';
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
  identitas: { jabatan: string | null; unitKerja: string | null };
  usulan:
    | (Pick<TrackerData, 'progress' | 'stages'> &
        Pick<
          TrackerData['usulan'],
          'statusKey' | 'statusLabel' | 'hasilVerifikasi' | 'jenisUsulan' | 'catatan'
        > & {
          /** False when an Admin Satker submitted it. */
          diajukanSendiri: boolean;
        })
    | null;
  /** Latest status changes of own proposals, newest first. */
  aktivitas: { id: number; judul: string; catatan: string | null; createdAt: string }[];
  angkaKredit: AngkaKreditNilai | null;
  /** The yearly report of this year. */
  laporan: { tahun: number; terkirim: boolean };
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

/** Tim JF: every card but `pengguna` follows the `jf` query. */
export interface TimJfDashboardData {
  type: 'tim_jf';
  /** Null for every JF. */
  jf: string | null;
  jfOptions: string[];
  ringkasan: { total: number; selesai: number; persenSelesai: number; perStatus: ChartBar[] };
  /** The 5 satkers with the most proposals. */
  tracking: { satker: string; selesai: number; total: number; persen: number }[];
  /** Verifikasi and perbaikan, waiting longest first; at most 4 items. */
  perluPerhatian: {
    total: number;
    items: {
      id: number;
      namaLengkap: string;
      satker: string;
      statusKey: StatusKey;
      statusLabel: string;
      sejak: string;
      hari: number;
    }[];
  };
  /** Proposals sent per month, the last 12 months. */
  tren: ChartBar[];
  /** Active accounts per role. */
  pengguna: ChartBar[];
}

/** GET dashboard: the shape depends on the role. */
export type DashboardData =
  PegawaiDashboardData | SatkerDashboardData | StaffDashboardData | TimJfDashboardData;
