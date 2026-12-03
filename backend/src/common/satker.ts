import { SATKER_LABELS } from './domain';

interface SatkerSource {
  satkerTipe?: string | null;
  satkerKode?: string | null;
  provinsiKode?: string | null;
}

export interface SatkerFields {
  satkerTipe?: string;
  satkerKode?: string;
  provinsiKode?: string | null;
}

/**
 * Satker fields from SSO or SIMPEG data (FR-SATKER-4). satkerKode: 0000 = Pusat, xx00 = Provinsi,
 * otherwise Kabupaten/Kota; the first two digits are the province; an explicit type wins.
 * Returns only what is known, so stored values are never cleared by empty ones. Pusat has no
 * province, so there `provinsiKode` is null on purpose.
 */
export function resolveSatker(source: SatkerSource): SatkerFields {
  const kode = source.satkerKode?.trim() ?? '';
  let tipe = source.satkerTipe?.trim() ?? '';
  let provinsi = source.provinsiKode?.trim() ?? '';

  const result: SatkerFields = {};
  if (/^\d{4}$/.test(kode)) {
    result.satkerKode = kode;
    tipe ||= kode === '0000' ? 'pusat' : kode.endsWith('00') ? 'provinsi' : 'kabkota';
    if (kode !== '0000') provinsi ||= kode.slice(0, 2);
  }
  if (Object.hasOwn(SATKER_LABELS, tipe)) result.satkerTipe = tipe;

  if (result.satkerTipe === 'pusat') result.provinsiKode = null;
  else if (/^\d{2}$/.test(provinsi)) result.provinsiKode = provinsi;
  return result;
}
