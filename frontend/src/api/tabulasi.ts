import type { StatusKey } from './usulan';

export interface SatkerRekap {
  key: string;
  satker: string;
  counts: Record<StatusKey, number>;
  total: number;
  persenSelesai: number;
}

/** GET tabulasi */
export interface TabulasiData {
  jf: string | null;
  tahun: number | null;
  options: { jf: string[]; tahun: number[] };
  statuses: { key: StatusKey; label: string }[];
  groups: { key: string; label: string; rows: SatkerRekap[] }[];
  total: Omit<SatkerRekap, 'key' | 'satker'>;
}
