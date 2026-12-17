import type { PageMeta, StaffFilters } from './staff';
import type { StatusKey, UsulanFormData } from './usulan';

/** GET satker/pegawai */
export interface PegawaiListData {
  data: {
    id: number;
    name: string;
    nip: string;
    jabatan: string | null;
    unitKerja: string | null;
    satkerLabel: string;
    satkerKode: string | null;
    /** Proposals that are not selesai; they do not stop a new one (FR-SATKER-9). */
    activeCount: number;
  }[];
  meta: PageMeta;
  /** Null when the Admin has no province. */
  provinsi: string | null;
}

/** GET satker/pegawai/:id (a new proposal) and GET satker/usulan/:id */
export interface SatkerFormData extends UsulanFormData {
  /** Null for a new proposal. */
  id: number | null;
  pegawaiId: number;
}

export interface OwnUsulanItem {
  id: number;
  statusKey: StatusKey | null;
  statusLabel: string;
  namaLengkap: string;
  nip: string;
  satuanKerja: string;
  jabatanFungsional: string;
  jenisUsulan: string;
  editable: boolean;
}

/** GET satker/usulan */
export interface OwnUsulanListData<T = OwnUsulanItem> {
  data: T[];
  meta: PageMeta;
  filters: Pick<StaffFilters, 'status'>;
}

/** GET satker/pelacakan */
export type TrackedUsulanListData = OwnUsulanListData<
  OwnUsulanItem & { progress: number; submittedAt: string }
>;
