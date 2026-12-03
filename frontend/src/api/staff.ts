import type { StatusKey, TrackerData } from './usulan';

interface Option<T extends string = string> {
  value: T;
  label: string;
}

export interface PageMeta {
  page: number;
  perPage: number;
  total: number;
}

export type StaffFilters = Record<'status' | 'satker' | 'provinsi', Option[]>;

export interface UsulanListItem {
  id: number;
  statusKey: StatusKey;
  statusLabel: string;
  hasilVerifikasi: 'ms' | 'tms' | null;
  catatan: string | null;
  namaLengkap: string;
  nip: string;
  email: string;
  satuanKerja: string;
  jabatanFungsional: string;
  jenisUsulan: string;
  nomorSurat: string;
  halSurat: string;
  submittedAt: string;
  diajukanOleh: string;
  hasSurat: boolean;
  hasSertifikat: boolean;
  hasilUkom: string | null;
}

/** GET verifikasi */
export interface VerifikasiListData {
  data: UsulanListItem[];
  meta: PageMeta;
  filters: StaffFilters;
}

export type Pemeriksaan = 'sesuai' | 'perlu_perbaikan';

/** GET verifikasi/:id */
export interface VerifikasiData {
  usulan: TrackerData['usulan'];
  logs: TrackerData['logs'];
  canReview: boolean;
  berkas: {
    key: string;
    label: string;
    file: {
      id: number;
      originalName: string;
      pemeriksaan: Pemeriksaan | null;
      catatan: string | null;
    } | null;
  }[];
}

export interface MonitoringItem extends UsulanListItem {
  progress: number;
  stages: Pick<TrackerData['stages'][number], 'key' | 'label' | 'state'>[];
  /** Empty when the user may not roll back. */
  rollbackTo: Option<StatusKey>[];
}

/** GET monitoring */
export interface MonitoringData {
  data: MonitoringItem[];
  meta: PageMeta;
  filters: StaffFilters;
  /** Follow the satker and province filters only (FR-MON-1). */
  counts: Record<StatusKey | 'total', number>;
}
