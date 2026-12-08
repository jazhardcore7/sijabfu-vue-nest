import type { LaporanStatus } from './angka-kredit';
import type { PageMeta } from './staff';

interface Option {
  value: string;
  label: string;
}

export interface LaporanReviewItem {
  id: number;
  tahun: number;
  nama: string;
  nip: string;
  satker: string;
  angkaKredit: number;
  status: LaporanStatus;
  statusLabel: string;
  submittedAt: string;
  reviewedAt: string | null;
}

/** GET laporan-angka-kredit: reports of every pegawai, for Tim JF and Super Admin. */
export interface LaporanReviewListData {
  data: LaporanReviewItem[];
  meta: PageMeta;
  /** No satker and province filters for an Admin Provinsi. */
  filters: Record<'tahun' | 'status', Option[]> & Partial<Record<'satker' | 'provinsi', Option[]>>;
}

/** GET laporan-angka-kredit/:id */
export interface LaporanReviewDetailData extends LaporanReviewItem {
  jabatan: string | null;
  unitKerja: string | null;
  catatan: string | null;
  buktiName: string;
  buktiSize: number;
  reviewCatatan: string | null;
  reviewedBy: string | null;
  canReview: boolean;
}

/** API of the reports: every pegawai for staff, the province for Admin Provinsi (read-only). */
export function laporanApi(satker: boolean): string {
  return satker ? 'satker/angka-kredit' : 'laporan-angka-kredit';
}

/** Address of the proof; `preview` opens it in the browser. */
export function laporanBuktiUrl(id: number, mode: 'preview' | 'download', satker = false): string {
  return `/api/${laporanApi(satker)}/${id}/bukti?mode=${mode}`;
}
