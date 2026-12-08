import type { BERKAS_PERSYARATAN, Role, SatkerTipe } from '../src/common/domain';
import { resolveSatker } from '../src/common/satker';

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
export const ANDI_NIP = '199606162021011003';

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

/** A dummy account with its own identity: not in the fake directory. */
export interface DummyAccount {
  nip: string;
  role: Role;
  name: string;
  email: string;
  jabatan: string;
  unitKerja: string | null;
  satkerTipe: SatkerTipe | null;
  satkerKode: string | null;
  provinsiKode: string | null;
  bidang?: string;
  kontak?: string;
}

type Identity = [nip: string, name: string, email: string, jabatan: string];

/** Satker fields from the BPS area code, read the same way as SSO and SIMPEG data. */
function akun(
  role: Role,
  [nip, name, email, jabatan]: Identity,
  unitKerja: string | null,
  satkerKode: string | null,
  extra: Pick<DummyAccount, 'bidang' | 'kontak'> = {},
): DummyAccount {
  const satker = satkerKode ? resolveSatker({ satkerKode }) : {};
  return {
    nip,
    role,
    name,
    email,
    jabatan,
    unitKerja,
    satkerTipe: (satker.satkerTipe as SatkerTipe | undefined) ?? null,
    satkerKode: satker.satkerKode ?? null,
    provinsiKode: satker.provinsiKode ?? null,
    ...extra,
  };
}

const BIRO_SDM = 'Biro SDM - BPS RI';
const DSIS = 'Direktorat Sistem Informasi Statistik - BPS RI';

const pegawai = (id: Identity, unitKerja: string | null, kode: string | null) =>
  akun('pegawai', id, unitKerja, kode);
const adminSatker = (id: Identity, kode: string, provinsi: string) =>
  akun('admin_satker', id, `BPS Provinsi ${provinsi}`, kode);
const timJf = (id: Identity, bidang: string, ext: string) =>
  akun('tim_jf', id, BIRO_SDM, '0000', { bidang, kontak: `${id[2]} · Ext. ${ext}` });
const superAdmin = (id: Identity, unitKerja: string) => akun('super_admin', id, unitKerja, '0000');

/**
 * FICTIONAL accounts next to the nine demo accounts: 20 per role in total. NIP: date of birth,
 * TMT CPNS (year and month), sex (1 male, 2 female), sequence number.
 */
export const DUMMY_ACCOUNTS: readonly DummyAccount[] = [
  // Pegawai Pusat
  pegawai(
    ['199204122015032001', 'Dewi Lestari, S.Si.', 'dewi.lestari@bps.go.id', 'Statistisi Ahli Muda'],
    'Direktorat Statistik Kependudukan dan Ketenagakerjaan - BPS RI',
    '0000',
  ),
  pegawai(
    [
      '199011072014031002',
      'Rudi Hartono, S.Kom.',
      'rudi.hartono@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
    '0000',
  ),
  pegawai(
    [
      '199703222019121001',
      'Fajar Nugroho, S.Tr.Stat.',
      'fajar.nugroho@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    'Direktorat Neraca Produksi - BPS RI',
    '0000',
  ),
  pegawai(
    [
      '198805302011012003',
      'Nur Aisyah, S.E., M.Si.',
      'nur.aisyah@bps.go.id',
      'Statistisi Ahli Muda',
    ],
    'Direktorat Statistik Harga - BPS RI',
    '0000',
  ),
  pegawai(
    [
      '198602142009021001',
      'Hendra Saputra, S.Kom., M.T.',
      'hendra.saputra@bps.go.id',
      'Pranata Komputer Ahli Madya',
    ],
    'Direktorat Diseminasi Statistik - BPS RI',
    '0000',
  ),
  // Pegawai Daerah, each in a province with an Admin Satker
  pegawai(
    [
      '199508172018021001',
      'Ahmad Fauzi, S.Tr.Stat.',
      'ahmad.fauzi@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    'BPS Kabupaten Bandung',
    '3204',
  ),
  pegawai(
    ['199112252014032002', 'Rina Marlina, S.Si.', 'rina.marlina@bps.go.id', 'Statistisi Ahli Muda'],
    'BPS Kabupaten Bekasi',
    '3216',
  ),
  pegawai(
    [
      '198707092010031003',
      'Bambang Setiawan, S.E.',
      'bambang.setiawan@bps.go.id',
      'Statistisi Ahli Muda',
    ],
    'BPS Kabupaten Bogor',
    '3201',
  ),
  pegawai(
    [
      '199810042021012001',
      'Putu Ayu Wulandari, S.Tr.Stat.',
      'putu.wulandari@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    'BPS Kota Surabaya',
    '3578',
  ),
  pegawai(
    [
      '199306182017011002',
      'Yusuf Maulana, S.Kom.',
      'yusuf.maulana@bps.go.id',
      'Pranata Komputer Ahli Pertama',
    ],
    'BPS Kota Cirebon',
    '3274',
  ),
  pegawai(
    [
      '199402282018031001',
      'I Made Arya Wiguna, S.Si.',
      'made.wiguna@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    'BPS Kota Denpasar',
    '5171',
  ),
  pegawai(
    [
      '199607112019031002',
      'Andi Muhammad Akbar, S.Tr.Stat.',
      'andi.akbar@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    'BPS Provinsi Sulawesi Selatan',
    '7300',
  ),
  pegawai(
    [
      '199001202013032004',
      'Siti Nurhaliza Lubis, S.E.',
      'siti.lubis@bps.go.id',
      'Statistisi Ahli Muda',
    ],
    'BPS Kota Medan',
    '1271',
  ),
  // New CPNS: SIMPEG has no satker for them yet
  pegawai(
    [
      '200101152024121001',
      'Rizky Ramadhan, S.Tr.Stat.',
      'rizky.ramadhan@bps.go.id',
      'Statistisi Ahli Pertama',
    ],
    null,
    null,
  ),

  // Admin Satuan Kerja Provinsi, one per province; Jawa Barat (32) is the demo account
  adminSatker(
    [
      '198403112008011001',
      'Teuku Rizal Fahmi, S.E.',
      'teuku.fahmi@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '1100',
    'Aceh',
  ),
  adminSatker(
    [
      '198609232010122002',
      'Lestari Br. Ginting, S.Sos.',
      'lestari.ginting@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    '1200',
    'Sumatera Utara',
  ),
  adminSatker(
    [
      '198712062011011004',
      'Rahmat Hidayat, S.Kom.',
      'rahmat.hidayat@bps.go.id',
      'Pranata SDM Aparatur Ahli Pertama',
    ],
    '1300',
    'Sumatera Barat',
  ),
  adminSatker(
    [
      '198902172012122003',
      'Desi Ratnasari, S.E.',
      'desi.ratnasari@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '1400',
    'Riau',
  ),
  adminSatker(
    [
      '198510302009031002',
      'M. Iqbal Pratama, S.H.',
      'iqbal.pratama@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    '1600',
    'Sumatera Selatan',
  ),
  adminSatker(
    [
      '198804142011011005',
      'Wahyu Kurniawan, S.Psi.',
      'wahyu.kurniawan@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    '1800',
    'Lampung',
  ),
  adminSatker(
    [
      '198301052007012002',
      'Novita Sari, S.E., M.M.',
      'novita.sari@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    '3100',
    'DKI Jakarta',
  ),
  adminSatker(
    [
      '198205192006041001',
      'Agus Santoso, S.Sos.',
      'agus.santoso@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '3300',
    'Jawa Tengah',
  ),
  adminSatker(
    [
      '198707282010122001',
      'Retno Wulandari, S.Psi.',
      'retno.wulandari@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    '3400',
    'DI Yogyakarta',
  ),
  adminSatker(
    [
      '198411092008011003',
      'Eko Prasetyo, S.E.',
      'eko.prasetyo@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '3500',
    'Jawa Timur',
  ),
  adminSatker(
    [
      '199002082014032001',
      'Siti Maryam, S.H.',
      'siti.maryam@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    '3600',
    'Banten',
  ),
  adminSatker(
    [
      '198512272009031001',
      'I Gusti Ngurah Putra, S.E.',
      'ngurah.putra@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '5100',
    'Bali',
  ),
  adminSatker(
    [
      '198806032011011002',
      'Lalu Muhammad Zaini, S.Pd.',
      'lalu.zaini@bps.go.id',
      'Pranata SDM Aparatur Ahli Pertama',
    ],
    '5200',
    'Nusa Tenggara Barat',
  ),
  adminSatker(
    [
      '198911152013032003',
      'Yohana Natalia, S.E.',
      'yohana.natalia@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    '6100',
    'Kalimantan Barat',
  ),
  adminSatker(
    [
      '198601212010011004',
      'Arief Budiman, S.Kom.',
      'arief.budiman@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '6400',
    'Kalimantan Timur',
  ),
  adminSatker(
    [
      '198710102011012004',
      'Grace Mamahit, S.E.',
      'grace.mamahit@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    '7100',
    'Sulawesi Utara',
  ),
  adminSatker(
    [
      '199004252014032002',
      'Andi Nurul Fadhilah, S.Psi.',
      'nurul.fadhilah@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    '7300',
    'Sulawesi Selatan',
  ),
  adminSatker(
    [
      '198308162007011002',
      'Johanis Latuconsina, S.Sos.',
      'johanis.latuconsina@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    '8100',
    'Maluku',
  ),
  adminSatker(
    [
      '198702042010011003',
      'Yakobus Wenda, S.E.',
      'yakobus.wenda@bps.go.id',
      'Pranata SDM Aparatur Ahli Pertama',
    ],
    '9400',
    'Papua',
  ),

  // Tim Pembinaan JF
  timJf(
    [
      '198106142005022001',
      'Ratna Dewi Anggraini, S.Si., M.Si.',
      'ratna.anggraini@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    'Koordinator Pembinaan Jabatan Fungsional',
    '4101',
  ),
  timJf(
    [
      '198909012012111001',
      'Muhammad Rizki Firmansyah, S.ST.',
      'rizki.firmansyah@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Verifikasi Berkas Usulan',
    '4102',
  ),
  timJf(
    [
      '199104172015032002',
      'Indah Permatasari, S.E.',
      'indah.permatasari@bps.go.id',
      'Pranata SDM Aparatur Ahli Pertama',
    ],
    'Verifikasi Berkas Usulan',
    '4103',
  ),
  timJf(
    [
      '199512082018021001',
      'Dimas Aditya Nugraha, S.Tr.Stat.',
      'dimas.nugraha@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    'Uji Kompetensi',
    '4104',
  ),
  timJf(
    [
      '198703252010122002',
      'Fitri Handayani, S.Psi., M.Psi.',
      'fitri.handayani@bps.go.id',
      'Asesor SDM Aparatur Ahli Muda',
    ],
    'Uji Kompetensi',
    '4105',
  ),
  timJf(
    [
      '199302112016021001',
      'Yoga Pratama, S.Kom.',
      'yoga.pratama@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    'Sistem Informasi Jabatan Fungsional',
    '4106',
  ),
  timJf(
    [
      '199208302015022001',
      'Ayu Kartika Sari, S.ST.',
      'ayu.kartika@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Penilaian Angka Kredit',
    '4107',
  ),
  timJf(
    [
      '198207192006021002',
      'Hadi Susanto, S.E., M.Si.',
      'hadi.susanto@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    'Penilaian Angka Kredit',
    '4108',
  ),
  timJf(
    [
      '199409062017012001',
      'Melati Puspitasari, S.Sos.',
      'melati.puspitasari@bps.go.id',
      'Pranata SDM Aparatur Ahli Pertama',
    ],
    'Layanan Konsultasi JF',
    '4109',
  ),
  timJf(
    [
      '198811232011011002',
      'Galih Wicaksono, S.ST., M.Stat.',
      'galih.wicaksono@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Formasi dan Kebutuhan JF',
    '4110',
  ),
  timJf(
    [
      '198504102008012003',
      'Sri Wahyuni, S.E.',
      'sri.wahyuni@bps.go.id',
      'Pranata SDM Aparatur Ahli Muda',
    ],
    'Administrasi Penetapan',
    '4111',
  ),
  timJf(
    [
      '199707142020121001',
      'Bayu Anggara, S.Tr.Stat.',
      'bayu.anggara@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    'Formasi dan Kebutuhan JF',
    '4112',
  ),
  timJf(
    [
      '199011282014032003',
      'Kartika Maharani, S.Psi.',
      'kartika.maharani@bps.go.id',
      'Asesor SDM Aparatur Ahli Pertama',
    ],
    'Uji Kompetensi',
    '4113',
  ),
  timJf(
    [
      '198612042010011003',
      'Taufik Hidayatullah, S.Kom., M.Kom.',
      'taufik.hidayatullah@bps.go.id',
      'Pranata Komputer Ahli Madya',
    ],
    'Sistem Informasi Jabatan Fungsional',
    '4114',
  ),
  timJf(
    [
      '199609192019012001',
      'Wulan Septiani, S.ST.',
      'wulan.septiani@bps.go.id',
      'Analis SDM Aparatur Ahli Pertama',
    ],
    'Pengembangan Kompetensi',
    '4115',
  ),
  timJf(
    [
      '198901272013031001',
      'Irfan Hakim, S.E.',
      'irfan.hakim@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Pengembangan Kompetensi',
    '4116',
  ),
  timJf(
    [
      '199305152017012002',
      'Larasati Ningrum, S.H.',
      'larasati.ningrum@bps.go.id',
      'Analis Hukum Ahli Pertama',
    ],
    'Regulasi Jabatan Fungsional',
    '4117',
  ),
  timJf(
    [
      '199110062014031002',
      'Andri Saputra, S.ST.',
      'andri.saputra@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Layanan Konsultasi JF',
    '4118',
  ),
  timJf(
    [
      '198408082008012004',
      'Maya Anggraeni, S.E., M.M.',
      'maya.anggraeni@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    'Administrasi Penetapan',
    '4119',
  ),

  // Super Admin
  superAdmin(
    [
      '197905152003121001',
      'Bambang Wijanarko, S.Si., M.Si.',
      'bambang.wijanarko@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '197811032002122001',
      'Endang Sulastri, S.E., M.M.',
      'endang.sulastri@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198002282004121002',
      'Gunawan Sasmita, S.Kom., M.T.',
      'gunawan.sasmita@bps.go.id',
      'Pranata Komputer Ahli Madya',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '198107072005022002',
      'Rosita Hasibuan, S.ST., M.Si.',
      'rosita.hasibuan@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198503182009011003',
      'Arif Rahman Hakim, S.Kom.',
      'arif.hakim@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '198612122010012005',
      'Diana Puspita, S.E.',
      'diana.puspita@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '197909092003121003',
      'Heru Purnomo, S.Si., M.Kom.',
      'heru.purnomo@bps.go.id',
      'Pranata Komputer Ahli Madya',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '198809262011012002',
      'Ika Septiana, S.ST.',
      'ika.septiana@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '197712202001121001',
      'Joko Susilo, S.E., M.Ak.',
      'joko.susilo@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198203242006042001',
      'Kurniasih, S.Sos.',
      'kurniasih@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198410112008011004',
      'Lukman Hakim, S.T.',
      'lukman.hakim@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '198905052012122003',
      'Mega Silvia, S.Kom.',
      'mega.silvia@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '198006012004121004',
      'Nanang Kosim, S.Si.',
      'nanang.kosim@bps.go.id',
      'Statistisi Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198710282011012003',
      'Oktaviani Rahayu, S.E.',
      'oktaviani.rahayu@bps.go.id',
      'Analis SDM Aparatur Ahli Muda',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '197804132002121002',
      'Purwanto, S.ST., M.Si.',
      'purwanto@bps.go.id',
      'Analis SDM Aparatur Ahli Madya',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    [
      '198311192007012003',
      'Ratih Kusumawardani, S.Kom., M.Cs.',
      'ratih.kusumawardani@bps.go.id',
      'Pranata Komputer Ahli Madya',
    ],
    DSIS,
  ),
  superAdmin(
    [
      '197611222000121001',
      'Slamet Riyadi, S.E.',
      'slamet.riyadi@bps.go.id',
      'Analis SDM Aparatur Ahli Utama',
    ],
    BIRO_SDM,
  ),
  superAdmin(
    ['198901302012122004', 'Tri Utami, S.ST.', 'tri.utami@bps.go.id', 'Pranata Komputer Ahli Muda'],
    DSIS,
  ),
  superAdmin(
    [
      '198508252009011005',
      'Wawan Setiawan, S.Kom.',
      'wawan.setiawan@bps.go.id',
      'Pranata Komputer Ahli Muda',
    ],
    DSIS,
  ),
];

/** One event of the state machine: kirim and kirim-ulang by the submitter, the rest by Tim JF. */
export type Langkah = 'kirim' | 'ms' | 'tms' | 'kirim-ulang' | 'surat' | 'sertifikat';

export interface UsulanSeed {
  /** The pegawai. Pusat submits alone; Daerah through the Admin Satker of the province. */
  nip: string;
  jenisUsulan: string;
  jabatanFungsional: string;
  /** Unique: a second run finds the proposal by it. */
  nomorSurat: string;
  halSurat: string;
  catatan?: string;
  dibuat: string;
  /** Empty for a draft. Times in Asia/Jakarta. */
  riwayat: {
    langkah: Langkah;
    at: string;
    catatan?: string;
    /** For tms: the file marked perlu_perbaikan. */
    perbaiki?: keyof typeof BERKAS_PERSYARATAN;
    hasilUkom?: string;
  }[];
}

const KENAIKAN = 'Uji Kompetensi Kenaikan Jenjang';
const PERPINDAHAN = 'Uji Kompetensi Perpindahan Jabatan Lain';

function usulan(
  nip: string,
  jenisUsulan: string,
  jabatanFungsional: string,
  nomorSurat: string,
  dibuat: string,
  riwayat: UsulanSeed['riwayat'],
): UsulanSeed {
  return {
    nip,
    jenisUsulan,
    jabatanFungsional,
    nomorSurat,
    halSurat: `Permohonan ${jenisUsulan}`,
    dibuat,
    riwayat,
  };
}

const wib = (time: string) => `${time}:00+07:00`;

/** 18 proposals of 17 pegawai over every status: 2 draf, 6 verifikasi, 2 perbaikan, 3 disetujui, 2 ditetapkan, 3 selesai. */
export const USULAN_DUMMY: readonly UsulanSeed[] = [
  {
    ...usulan(BUDI_NIP, KENAIKAN, 'Statistisi', '001/BPS/XI/2026', wib('2026-11-24T13:10'), [
      { langkah: 'kirim', at: wib('2026-11-25T09:00') },
    ]),
    catatan: 'Berkas lengkap. Sedang menunggu verifikasi kelayakan kuota oleh Tim Pembinaan JF.',
  },
  usulan(ANDI_NIP, KENAIKAN, 'Statistisi', 'B-112/02000/KP.320/11/2026', wib('2026-11-28T15:30'), [
    { langkah: 'kirim', at: wib('2026-11-29T10:05') },
    {
      langkah: 'tms',
      at: wib('2026-12-01T14:20'),
      catatan: 'SKP tahun 2025 belum ditandatangani pejabat penilai.',
      perbaiki: 'skp',
    },
    { langkah: 'kirim-ulang', at: wib('2026-12-02T08:45') },
  ]),
  usulan(
    '199204122015032001',
    KENAIKAN,
    'Statistisi',
    'B-131/02200/KP.320/12/2026',
    wib('2026-12-05T10:15'),
    [],
  ),
  usulan(
    '199011072014031002',
    KENAIKAN,
    'Pranata Komputer',
    'B-098/02600/KP.320/11/2026',
    wib('2026-11-17T09:00'),
    [
      { langkah: 'kirim', at: wib('2026-11-18T08:30') },
      {
        langkah: 'tms',
        at: wib('2026-11-21T13:40'),
        catatan: 'Sertifikat pelatihan JF Pranata Komputer belum dilampirkan.',
        perbaiki: 'sertifikat_pelatihan',
      },
    ],
  ),
  usulan(
    '199703222019121001',
    KENAIKAN,
    'Statistisi',
    'B-087/02300/KP.320/11/2026',
    wib('2026-11-10T11:00'),
    [
      { langkah: 'kirim', at: wib('2026-11-11T09:20') },
      { langkah: 'ms', at: wib('2026-11-19T15:05'), catatan: 'Berkas lengkap dan sesuai.' },
    ],
  ),
  usulan(
    '198805302011012003',
    KENAIKAN,
    'Statistisi',
    'B-061/02400/KP.320/10/2026',
    wib('2026-10-20T10:00'),
    [
      { langkah: 'kirim', at: wib('2026-10-21T08:15') },
      { langkah: 'ms', at: wib('2026-10-28T14:00'), catatan: 'Memenuhi syarat.' },
      { langkah: 'surat', at: wib('2026-11-12T10:30'), catatan: 'Jadwal uji kompetensi menyusul.' },
    ],
  ),
  usulan(
    '198602142009021001',
    KENAIKAN,
    'Pranata Komputer',
    'B-034/02500/KP.320/09/2026',
    wib('2026-09-14T09:30'),
    [
      { langkah: 'kirim', at: wib('2026-09-15T08:00') },
      { langkah: 'ms', at: wib('2026-09-22T11:10') },
      { langkah: 'surat', at: wib('2026-10-05T09:45') },
      {
        langkah: 'sertifikat',
        at: wib('2026-11-03T16:00'),
        catatan: 'Lulus uji kompetensi.',
        hasilUkom: 'Lulus',
      },
    ],
  ),
  usulan(
    '200001012024011001',
    'Inpassing',
    'Pranata Komputer',
    'B-045/32000/KP.320/11/2026',
    wib('2026-11-04T09:00'),
    [
      { langkah: 'kirim', at: wib('2026-11-05T10:00') },
      { langkah: 'ms', at: wib('2026-11-13T14:30'), catatan: 'Berkas memenuhi syarat.' },
    ],
  ),
  usulan(
    '200002022024012002',
    KENAIKAN,
    'Statistisi',
    'B-052/32000/KP.320/11/2026',
    wib('2026-11-12T08:30'),
    [
      { langkah: 'kirim', at: wib('2026-11-13T09:10') },
      {
        langkah: 'tms',
        at: wib('2026-11-20T10:25'),
        catatan: 'Pas foto tidak sesuai ketentuan (latar merah, ukuran 4x6).',
        perbaiki: 'pas_foto',
      },
    ],
  ),
  usulan(
    '200003032024013003',
    'Konsultasi JF',
    'Statistisi',
    'B-077/33000/KP.320/11/2026',
    wib('2026-11-26T13:00'),
    [{ langkah: 'kirim', at: wib('2026-11-27T09:40') }],
  ),
  usulan(
    '199508172018021001',
    KENAIKAN,
    'Statistisi',
    'B-061/32000/KP.320/12/2026',
    wib('2026-12-03T14:00'),
    [],
  ),
  usulan(
    '199112252014032002',
    KENAIKAN,
    'Statistisi',
    'B-029/32000/KP.320/08/2026',
    wib('2026-08-17T09:00'),
    [
      { langkah: 'kirim', at: wib('2026-08-18T08:30') },
      { langkah: 'ms', at: wib('2026-08-25T13:15') },
      { langkah: 'surat', at: wib('2026-09-08T10:00') },
      { langkah: 'sertifikat', at: wib('2026-10-14T15:20'), hasilUkom: 'Lulus' },
    ],
  ),
  usulan(
    '198707092010031003',
    KENAIKAN,
    'Statistisi',
    'B-071/32000/KP.320/10/2026',
    wib('2026-10-12T10:30'),
    [
      { langkah: 'kirim', at: wib('2026-10-13T09:00') },
      { langkah: 'ms', at: wib('2026-10-20T11:30') },
      { langkah: 'surat', at: wib('2026-11-09T14:10') },
    ],
  ),
  usulan(
    '199810042021012001',
    KENAIKAN,
    'Statistisi',
    'B-090/35000/KP.320/12/2026',
    wib('2026-12-01T09:00'),
    [{ langkah: 'kirim', at: wib('2026-12-02T10:30') }],
  ),
  usulan(
    '199306182017011002',
    'Konsultasi JF',
    'Pranata Komputer',
    'B-018/32000/KP.320/05/2026',
    wib('2026-05-11T09:00'),
    [
      { langkah: 'kirim', at: wib('2026-05-12T09:30') },
      { langkah: 'ms', at: wib('2026-05-19T10:00') },
      { langkah: 'surat', at: wib('2026-06-02T13:00') },
      { langkah: 'sertifikat', at: wib('2026-07-07T15:45'), hasilUkom: 'Lulus' },
    ],
  ),
  usulan(
    '199306182017011002',
    PERPINDAHAN,
    'Pranata Komputer',
    'B-084/32000/KP.320/11/2026',
    wib('2026-11-19T10:00'),
    [
      { langkah: 'kirim', at: wib('2026-11-20T08:50') },
      {
        langkah: 'tms',
        at: wib('2026-11-27T14:35'),
        catatan: 'Surat rekomendasi harus ditandatangani Kepala BPS Provinsi.',
        perbaiki: 'surat_rekomendasi',
      },
      // Stage 2B: sent again, so the Jawa Barat queue has a proposal waiting at Tim JF
      { langkah: 'kirim-ulang', at: wib('2026-11-30T09:15') },
    ],
  ),
  usulan(
    '199402282018031001',
    KENAIKAN,
    'Statistisi',
    'B-066/51000/KP.320/11/2026',
    wib('2026-11-02T09:00'),
    [
      { langkah: 'kirim', at: wib('2026-11-03T09:15') },
      { langkah: 'ms', at: wib('2026-11-10T10:40') },
    ],
  ),
  usulan(
    '199001202013032004',
    KENAIKAN,
    'Statistisi',
    'B-102/12000/KP.320/12/2026',
    wib('2026-12-03T08:00'),
    [{ langkah: 'kirim', at: wib('2026-12-04T09:25') }],
  ),
];

/** Time of the last Harmonis sync in the seed. These pegawai have not synced yet. */
export const ANGKA_KREDIT_SYNCED_AT = wib('2026-12-02T07:00');
export const BELUM_SINKRON_HARMONIS: readonly string[] = ['199607112019031002'];

type Review = { status: 'terkirim' } | { status: 'diterima' | 'perbaikan'; catatan?: string };

const DITERIMA: Review = { status: 'diterima' };
const MENUNGGU: Review = { status: 'terkirim' };
const perbaikan = (catatan: string): Review => ({ status: 'perbaikan', catatan });

const LAPOR_2025: [string, Review][] = [
  [BUDI_NIP, DITERIMA],
  ['199808182022032005', DITERIMA],
  [ANDI_NIP, perbaikan('Bukti belum memuat tanda tangan pejabat penilai. Unggah ulang PAK 2025.')],
  ['199204122015032001', DITERIMA],
  ['199011072014031002', DITERIMA],
  ['199703222019121001', perbaikan('Angka kredit pada bukti berbeda dengan Harmonis.')],
  ['198805302011012003', DITERIMA],
  ['198602142009021001', DITERIMA],
  ['199508172018021001', DITERIMA],
  ['199112252014032002', DITERIMA],
  ['198707092010031003', DITERIMA],
  ['199810042021012001', DITERIMA],
  ['199306182017011002', DITERIMA],
  ['199402282018031001', MENUNGGU],
  ['199001202013032004', DITERIMA],
];
const LAPOR_2026: [string, Review][] = [
  [BUDI_NIP, MENUNGGU],
  ['199808182022032005', DITERIMA],
  ['199204122015032001', DITERIMA],
  [
    '199703222019121001',
    perbaikan('Halaman kedua bukti tidak terbaca. Unggah ulang hasil pindaian yang jelas.'),
  ],
  ['198805302011012003', DITERIMA],
  ['198602142009021001', DITERIMA],
  ['199112252014032002', MENUNGGU],
  ['198707092010031003', perbaikan('Bukti yang diunggah adalah PAK tahun 2024.')],
  ['199402282018031001', MENUNGGU],
  ['199001202013032004', MENUNGGU],
];

/**
 * Yearly reports already sent: 2025 for most pegawai, 2026 for half of them (not Andi). Reviewed
 * reports were reviewed by the first demo Tim JF account at `reviewedAt`.
 */
export const LAPORAN_AK_DUMMY: readonly {
  nip: string;
  tahun: number;
  at: string;
  review: Review;
  reviewedAt: string;
}[] = [
  ...LAPOR_2025.map(([nip, review], i) => ({
    nip,
    tahun: 2025,
    at: wib(`2025-11-${10 + i}T09:00`),
    review,
    reviewedAt: wib(`2025-12-${String(1 + i).padStart(2, '0')}T14:00`),
  })),
  ...LAPOR_2026.map(([nip, review], i) => ({
    nip,
    tahun: 2026,
    at: wib(`2026-11-${16 + i}T10:30`),
    review,
    reviewedAt: wib(`2026-11-${27 + Math.floor(i / 4)}T13:${String(10 + i).padStart(2, '0')}`),
  })),
];

const PERENCANA = 'Perencana';
const ANALIS_SDM = 'Analis SDM Aparatur';
const HUMAS = 'Pranata Humas';
const ARSIPARIS = 'Arsiparis';
const ASISTEN = 'Asisten Statistisi';
const PRAKOM = 'Pranata Komputer';
const STATISTISI = 'Statistisi';

/** [nip, jenis usulan, jabatan fungsional, day of sending, sent back once with TMS] */
const HISTORIS: [string, string, string, string, boolean][] = [
  ['198602142009021001', KENAIKAN, PRAKOM, '2025-11-10', false],
  ['199112252014032002', KENAIKAN, STATISTISI, '2025-12-08', true],
  ['199011072014031002', KENAIKAN, PRAKOM, '2026-01-12', false],
  ['200001012024011001', KENAIKAN, PRAKOM, '2026-01-19', true],
  ['199306182017011002', PERPINDAHAN, ARSIPARIS, '2026-01-26', false],
  ['199703222019121001', KENAIKAN, STATISTISI, '2026-02-09', false],
  ['198602142009021001', PERPINDAHAN, ANALIS_SDM, '2026-02-16', false],
  ['198707092010031003', KENAIKAN, STATISTISI, '2026-02-23', true],
  ['198805302011012003', PERPINDAHAN, PERENCANA, '2026-03-09', false],
  ['200002022024012002', KENAIKAN, ASISTEN, '2026-03-16', false],
  ['199810042021012001', KENAIKAN, STATISTISI, '2026-03-23', false],
  ['199011072014031002', PERPINDAHAN, HUMAS, '2026-04-06', true],
  ['200003032024013003', KENAIKAN, ASISTEN, '2026-04-13', false],
  ['199112252014032002', PERPINDAHAN, PERENCANA, '2026-04-20', false],
  ['199402282018031001', KENAIKAN, STATISTISI, '2026-04-27', true],
  ['200001012024011001', PERPINDAHAN, ARSIPARIS, '2026-05-11', false],
  ['199001202013032004', KENAIKAN, STATISTISI, '2026-05-18', false],
  ['199703222019121001', PERPINDAHAN, ANALIS_SDM, '2026-06-08', false],
  ['198602142009021001', KENAIKAN, PRAKOM, '2026-06-15', true],
  ['198707092010031003', PERPINDAHAN, PERENCANA, '2026-06-22', false],
  ['198805302011012003', KENAIKAN, STATISTISI, '2026-07-06', false],
  ['199402282018031001', PERPINDAHAN, HUMAS, '2026-07-06', false],
  ['199011072014031002', KENAIKAN, PRAKOM, '2026-07-13', false],
  ['200002022024012002', PERPINDAHAN, STATISTISI, '2026-07-20', true],
  ['199810042021012001', PERPINDAHAN, ANALIS_SDM, '2026-07-27', false],
  ['200001012024011001', KENAIKAN, PRAKOM, '2026-08-10', false],
  ['200003032024013003', PERPINDAHAN, STATISTISI, '2026-08-17', false],
  ['198707092010031003', KENAIKAN, STATISTISI, '2026-08-24', false],
  ['199703222019121001', KENAIKAN, STATISTISI, '2026-09-07', true],
  ['199402282018031001', KENAIKAN, STATISTISI, '2026-09-21', false],
  ['199001202013032004', PERPINDAHAN, ARSIPARIS, '2026-09-28', false],
  ['199810042021012001', KENAIKAN, STATISTISI, '2026-10-05', false],
];

const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * 32 finished proposals of 13 pegawai over the last 12 months, for the Tim JF dashboard and
 * Tabulasi. Each one ends before the next proposal of its pegawai is made, so the proposals of
 * USULAN_DUMMY stay the latest. Andi, Budi and pegawai with a draft or without a proposal get none.
 */
export const USULAN_HISTORIS: readonly UsulanSeed[] = HISTORIS.map(
  ([nip, jenis, jf, day, tms], i) => {
    const [year, month] = day.split('-');
    const kirim = (days: number, time: string) => wib(`${addDays(day, days)}T${time}`);
    return usulan(
      nip,
      jenis,
      jf,
      `H-${String(i + 1).padStart(3, '0')}/KP.320/${month}/${year}`,
      kirim(-2, '10:00'),
      [
        { langkah: 'kirim', at: kirim(0, '09:00') },
        ...(tms
          ? [
              {
                langkah: 'tms' as const,
                at: kirim(3, '14:00'),
                catatan: 'SKP belum ditandatangani pejabat penilai.',
                perbaiki: 'skp' as const,
              },
              { langkah: 'kirim-ulang' as const, at: kirim(6, '08:30') },
            ]
          : []),
        { langkah: 'ms', at: kirim(9, '15:00'), catatan: 'Berkas memenuhi syarat.' },
        { langkah: 'surat', at: kirim(16, '10:00') },
        { langkah: 'sertifikat', at: kirim(30, '15:30'), hasilUkom: 'Lulus' },
      ],
    );
  },
);
