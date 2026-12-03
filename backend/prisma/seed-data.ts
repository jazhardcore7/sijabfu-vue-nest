import type { Role, SatkerTipe } from '../src/common/domain';

interface DemoAccount {
  nip: string;
  role: Role;
  satkerTipe: SatkerTipe;
  satkerKode: string | null;
  provinsiKode: string | null;
  bidang?: string;
  kontak?: string;
}

const PUSAT = { satkerTipe: 'pusat', satkerKode: '0000', provinsiKode: null } as const;

/** Name, email, jabatan and unit kerja come from the fake directory, matched by NIP (PRD 6.3). */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    nip: '198501012010011001',
    role: 'tim_jf',
    ...PUSAT,
    bidang: 'Biro SDM - Pembinaan Jabatan Fungsional',
    kontak: 'jabatanfungsional@bps.go.id',
  },
  // PRD 13.4: placeholder until the first real Super Admin NIP is known
  { nip: '198001012005011001', role: 'super_admin', ...PUSAT },
  { nip: '199505152020121002', role: 'pegawai', ...PUSAT },
  // Siti stays Pusat without a satker code, as in the Laravel app
  { nip: '199808182022032005', role: 'pegawai', ...PUSAT, satkerKode: null },
  { nip: '199606162021011003', role: 'pegawai', ...PUSAT },
  {
    nip: '199001012015011001',
    role: 'admin_satker',
    satkerTipe: 'provinsi',
    satkerKode: '3200',
    provinsiKode: '32',
  },
  {
    nip: '200001012024011001',
    role: 'pegawai',
    satkerTipe: 'provinsi',
    satkerKode: '3200',
    provinsiKode: '32',
  },
  {
    nip: '200002022024012002',
    role: 'pegawai',
    satkerTipe: 'kabkota',
    satkerKode: '3273',
    provinsiKode: '32',
  },
  {
    nip: '200003032024013003',
    role: 'pegawai',
    satkerTipe: 'provinsi',
    satkerKode: '3300',
    provinsiKode: '33',
  },
];

export const BUDI_NIP = '199505152020121002';

/** FR-REG-3: records without a file. */
export const REGULASI_AWAL = [
  {
    kategori: 'Peraturan Kepala BPS',
    nomor: 'Perka BPS No. 4 Tahun 2020',
    judul: 'Petunjuk Pelaksanaan Jabatan Fungsional Statistisi dan Angka Kreditnya',
    tahun: 2020,
  },
  {
    kategori: 'Peraturan Kepala BPS',
    nomor: 'Perka BPS No. 7 Tahun 2021',
    judul: 'Pedoman Penilaian Angka Kredit Jabatan Fungsional Statistisi',
    tahun: 2021,
  },
  {
    kategori: 'Peraturan Kepala BPS',
    nomor: 'Perka BPS No. 2 Tahun 2023',
    judul: 'Standar Kompetensi Jabatan Fungsional di Lingkungan BPS RI',
    tahun: 2023,
  },
  {
    kategori: 'Peraturan MenPAN-RB',
    nomor: 'PermenPAN-RB No. 26 Tahun 2016',
    judul:
      'Pengangkatan Pegawai Negeri Sipil dalam Jabatan Fungsional melalui Penyesuaian/Inpassing',
    tahun: 2016,
  },
  {
    kategori: 'Peraturan MenPAN-RB',
    nomor: 'PermenPAN-RB No. 13 Tahun 2019',
    judul: 'Pengusulan, Penetapan, dan Pembinaan Jabatan Fungsional PNS',
    tahun: 2019,
  },
  {
    kategori: 'Peraturan MenPAN-RB',
    nomor: 'PermenPAN-RB No. 1 Tahun 2023',
    judul: 'Jabatan Fungsional Pranata Komputer',
    tahun: 2023,
  },
  {
    kategori: 'Peraturan BKN',
    nomor: 'Perka BKN No. 11 Tahun 2022',
    judul: 'Petunjuk Teknis Pengangkatan dalam Jabatan Fungsional melalui Uji Kompetensi',
    tahun: 2022,
  },
  {
    kategori: 'Peraturan BKN',
    nomor: 'Perka BKN No. 6 Tahun 2023',
    judul: 'Penetapan Standar Angka Kredit Jabatan Fungsional',
    tahun: 2023,
  },
] as const;
