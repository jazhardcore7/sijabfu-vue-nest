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

/** Status of a pegawai on the Admin Provinsi dashboard: the latest proposal, or none. */
export type PegawaiWilayahStatus = StatusKey | 'draf' | 'belum';

/** Admin Provinsi: the whole province, filtered by the `jf` query (stage 2B). */
export interface SatkerDashboardData {
  type: 'admin_satker';
  /** Null when the Admin has no province. */
  provinsi: { kode: string; nama: string } | null;
  unitKerja: string | null;
  jf: string | null;
  jfOptions: string[];
  ringkasan: TimJfDashboardData['ringkasan'];
  /** Waiting for Tim JF, oldest first; at most 5 items. */
  antrean: {
    total: number;
    items: {
      jenis: 'usulan' | 'angka_kredit';
      id: number;
      nama: string;
      satker: string;
      label: string;
      sejak: string;
      hari: number;
      /** A proposal opens in Pelacakan only when this Admin submitted it. */
      bisaDibuka: boolean;
    }[];
  };
  tracking: TimJfDashboardData['tracking'];
  /** Pegawai in scope by name; at most 5 items. */
  pegawai: {
    total: number;
    items: {
      id: number;
      nama: string;
      jabatan: string | null;
      status: { key: PegawaiWilayahStatus; label: string };
      belumLaporAk: boolean;
      bisaDiajukan: boolean;
    }[];
  };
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
