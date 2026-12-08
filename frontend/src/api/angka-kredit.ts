export interface AngkaKreditNilai {
  nilai: number;
  syncedAt: string;
}

export interface LaporanAngkaKredit {
  tahun: number;
  angkaKredit: number;
  buktiName: string;
  catatan: string | null;
  status: LaporanStatus;
  statusLabel: string;
  submittedAt: string;
  /** Note of Tim Pembinaan JF; there when the status is perbaikan. */
  reviewCatatan: string | null;
  reviewedAt: string | null;
}

/** terkirim waits for the review of Tim Pembinaan JF. */
export type LaporanStatus = 'terkirim' | 'diterima' | 'perbaikan';

/** GET angka-kredit: data of the signed-in pegawai only. */
export interface AngkaKreditData {
  angkaKredit: AngkaKreditNilai | null;
  tahun: number;
  laporanTahunIni: LaporanAngkaKredit | null;
  riwayat: LaporanAngkaKredit[];
  maxMb: number;
}

/** POST angka-kredit/sinkron: a failed sync is a warning. */
export interface SinkronResult {
  ok: boolean;
  message: string;
  angkaKredit: AngkaKreditNilai | null;
}

const nilaiFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });

/** "62,5" */
export function formatAngkaKredit(nilai: number): string {
  return nilaiFormat.format(nilai);
}

/** Address of a report to send again after Perlu Perbaikan. */
export function kirimUlangUrl(tahun: number): string {
  return `angka-kredit/laporan/${tahun}/kirim-ulang`;
}

/** Address of the proof of a report; `preview` opens it in the browser. */
export function buktiUrl(tahun: number, mode: 'preview' | 'download'): string {
  return `/api/angka-kredit/laporan/${tahun}/bukti?mode=${mode}`;
}
