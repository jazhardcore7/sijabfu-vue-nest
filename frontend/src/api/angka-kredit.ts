export interface AngkaKreditNilai {
  nilai: number;
  syncedAt: string;
}

export interface LaporanAngkaKredit {
  tahun: number;
  angkaKredit: number;
  buktiName: string;
  catatan: string | null;
  status: string;
  submittedAt: string;
}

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

/** Address of the proof of a report; `preview` opens it in the browser. */
export function buktiUrl(tahun: number, mode: 'preview' | 'download'): string {
  return `/api/angka-kredit/laporan/${tahun}/bukti?mode=${mode}`;
}
