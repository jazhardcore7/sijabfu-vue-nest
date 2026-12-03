/** Enum-like values stored as strings (PRD 6.1). Labels are copied from the Laravel app. */

/** Key order is also the sort order of docs/AKUN_UJI.md. */
export const ROLE_LABELS = {
  pegawai: 'Pegawai',
  tim_jf: 'Tim Pembinaan JF',
  super_admin: 'Super Admin',
  admin_satker: 'Admin Satuan Kerja Provinsi',
} as const;
export type Role = keyof typeof ROLE_LABELS;

export const SATKER_LABELS = {
  pusat: 'Pusat',
  provinsi: 'Provinsi',
  kabkota: 'Kabupaten/Kota',
} as const;
export type SatkerTipe = keyof typeof SATKER_LABELS;

export type StatusKey = 'verifikasi' | 'perbaikan' | 'disetujui' | 'ditetapkan' | 'selesai';

/** Slot keys of the eight required documents (PRD 6.2). */
export const BERKAS_PERSYARATAN = {
  sk_cpns_pns: 'SK CPNS / PNS',
  ijazah_transkrip: 'Ijazah dan Transkrip Nilai',
  skp: 'Penilaian Kinerja Pegawai (SKP) 2 Tahun Terakhir',
  identitas: 'KTP / Kartu Identitas Pegawai BPS',
  surat_rekomendasi: 'Surat Rekomendasi Pimpinan Unit Kerja',
  sertifikat_pelatihan: 'Sertifikat Pelatihan JF Relevan',
  pas_foto: 'Pas Foto Formal Terbaru 4x6',
  dupak: 'DUPAK / Bukti Capaian Angka Kredit Terakhir',
} as const;

/** BPS province codes (FR-SATKER-3). */
export const PROVINSI: Record<string, string> = {
  '11': 'Aceh',
  '12': 'Sumatera Utara',
  '13': 'Sumatera Barat',
  '14': 'Riau',
  '15': 'Jambi',
  '16': 'Sumatera Selatan',
  '17': 'Bengkulu',
  '18': 'Lampung',
  '19': 'Kepulauan Bangka Belitung',
  '21': 'Kepulauan Riau',
  '31': 'DKI Jakarta',
  '32': 'Jawa Barat',
  '33': 'Jawa Tengah',
  '34': 'DI Yogyakarta',
  '35': 'Jawa Timur',
  '36': 'Banten',
  '51': 'Bali',
  '52': 'Nusa Tenggara Barat',
  '53': 'Nusa Tenggara Timur',
  '61': 'Kalimantan Barat',
  '62': 'Kalimantan Tengah',
  '63': 'Kalimantan Selatan',
  '64': 'Kalimantan Timur',
  '65': 'Kalimantan Utara',
  '71': 'Sulawesi Utara',
  '72': 'Sulawesi Tengah',
  '73': 'Sulawesi Selatan',
  '74': 'Sulawesi Tenggara',
  '75': 'Gorontalo',
  '76': 'Sulawesi Barat',
  '81': 'Maluku',
  '82': 'Maluku Utara',
  '91': 'Papua Barat',
  '92': 'Papua Barat Daya',
  '94': 'Papua',
  '95': 'Papua Selatan',
  '96': 'Papua Tengah',
  '97': 'Papua Pegunungan',
};
