import type { PageMeta } from './staff';

export interface RegulasiItem {
  id: number;
  judul: string;
  kategori: string;
  nomor: string;
  tahun: number;
  hasFile: boolean;
}

/** GET regulasi: every category, in display order. */
export interface RegulasiData {
  data: { kategori: string; items: RegulasiItem[] }[];
}

/** What the form accepts. */
export interface RegulasiFormOptions {
  kategori: string[];
  tahunMin: number;
  tahunMax: number;
  maxMb: number;
}

/** GET admin/regulasi */
export interface AdminRegulasiData {
  data: RegulasiItem[];
  meta: PageMeta;
  form: RegulasiFormOptions;
}
