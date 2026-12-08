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
  filters: Record<'tahun' | 'status' | 'satker' | 'provinsi', Option[]>;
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

/** Address of the proof; `preview` opens it in the browser. */
export function laporanBuktiUrl(id: number, mode: 'preview' | 'download'): string {
  return `/api/laporan-angka-kredit/${id}/bukti?mode=${mode}`;
}
