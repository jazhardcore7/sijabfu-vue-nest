import type { Role, SatkerTipe } from '../common/domain';
import { resolveSatker } from '../common/satker';

/** A dummy account. Its identity is also in the fake directory (stage 3), for the SIMPEG sync. */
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
const pimpinan = (id: Identity, unitKerja: string) => akun('pimpinan', id, unitKerja, '0000');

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
  // Pimpinan (stage 3): Pusat, read-only
  pimpinan(
    [
      '196803121994031001',
      'Ir. Haryanto Wibisono, M.Sc.',
      'haryanto.wibisono@bps.go.id',
      'Sekretaris Utama',
    ],
    'Sekretariat Utama - BPS RI',
  ),
  pimpinan(
    [
      '196907251995032001',
      'Dr. Sri Wahyuningsih, M.Si.',
      'sri.wahyuningsih@bps.go.id',
      'Deputi Bidang Statistik Sosial',
    ],
    'Kedeputian Bidang Statistik Sosial - BPS RI',
  ),
  pimpinan(
    [
      '197002141996031002',
      'Dr. Agus Prasetyo, M.Ec.Dev.',
      'agus.prasetyo@bps.go.id',
      'Deputi Bidang Statistik Produksi',
    ],
    'Kedeputian Bidang Statistik Produksi - BPS RI',
  ),
  pimpinan(
    [
      '197105091997032002',
      'Dr. Lestari Handayani, S.Si., M.Si.',
      'lestari.handayani@bps.go.id',
      'Deputi Bidang Statistik Distribusi dan Jasa',
    ],
    'Kedeputian Bidang Statistik Distribusi dan Jasa - BPS RI',
  ),
  pimpinan(
    [
      '196911301995031003',
      'Dr. Teguh Santoso, M.A.',
      'teguh.santoso@bps.go.id',
      'Deputi Bidang Neraca dan Analisis Statistik',
    ],
    'Kedeputian Bidang Neraca dan Analisis Statistik - BPS RI',
  ),
  pimpinan(
    [
      '197203171998031001',
      'Dr. Imam Mahfudz, S.ST., M.Sc.',
      'imam.mahfudz@bps.go.id',
      'Deputi Bidang Metodologi dan Informasi Statistik',
    ],
    'Kedeputian Bidang Metodologi dan Informasi Statistik - BPS RI',
  ),
  pimpinan(
    [
      '197008221996022001',
      'Dra. Nurhayati Siregar, M.M.',
      'nurhayati.siregar@bps.go.id',
      'Inspektur Utama',
    ],
    'Inspektorat Utama - BPS RI',
  ),
  pimpinan(
    [
      '197304051999031002',
      'Bayu Kurniawan, S.E., M.M.',
      'bayu.kurniawan@bps.go.id',
      'Kepala Biro Sumber Daya Manusia',
    ],
    'Biro SDM - BPS RI',
  ),
  pimpinan(
    [
      '197409192000032001',
      'Ratna Dewi Anggraeni, S.Si., M.Si.',
      'ratna.anggraeni@bps.go.id',
      'Kepala Biro Perencanaan',
    ],
    'Biro Perencanaan - BPS RI',
  ),
  pimpinan(
    [
      '197112281997031004',
      'Wahyu Hidayat, S.E., M.Ak.',
      'wahyu.hidayat@bps.go.id',
      'Kepala Biro Keuangan',
    ],
    'Biro Keuangan - BPS RI',
  ),
  pimpinan(
    [
      '197506132001121001',
      'Andri Gunawan, S.H., M.H.',
      'andri.gunawan@bps.go.id',
      'Kepala Biro Hubungan Masyarakat dan Hukum',
    ],
    'Biro Hubungan Masyarakat dan Hukum - BPS RI',
  ),
  pimpinan(
    [
      '197207302000121002',
      'Sutrisno Hadi, S.Sos., M.Si.',
      'sutrisno.hadi@bps.go.id',
      'Kepala Biro Umum',
    ],
    'Biro Umum - BPS RI',
  ),
  pimpinan(
    [
      '197401262000122002',
      'Dr. Yulia Kartikasari, S.ST., M.Si.',
      'yulia.kartikasari@bps.go.id',
      'Direktur Statistik Kependudukan dan Ketenagakerjaan',
    ],
    'Direktorat Statistik Kependudukan dan Ketenagakerjaan - BPS RI',
  ),
  pimpinan(
    [
      '197510082001122003',
      'Fitri Rahmadani, S.Si., M.E.',
      'fitri.rahmadani@bps.go.id',
      'Direktur Statistik Kesejahteraan Rakyat',
    ],
    'Direktorat Statistik Kesejahteraan Rakyat - BPS RI',
  ),
  pimpinan(
    [
      '197306242000031003',
      'Eko Widodo, S.ST., M.Si.',
      'eko.widodo@bps.go.id',
      'Direktur Statistik Harga',
    ],
    'Direktorat Statistik Harga - BPS RI',
  ),
  pimpinan(
    [
      '197611112002121004',
      'Dr. Rizal Firmansyah, S.ST., M.Stat.',
      'rizal.firmansyah@bps.go.id',
      'Direktur Neraca Produksi',
    ],
    'Direktorat Neraca Produksi - BPS RI',
  ),
  pimpinan(
    [
      '197702152003122004',
      'Desi Purwaningsih, S.Kom., M.T.',
      'desi.purwaningsih@bps.go.id',
      'Direktur Sistem Informasi Statistik',
    ],
    'Direktorat Sistem Informasi Statistik - BPS RI',
  ),
  pimpinan(
    [
      '197512042001121005',
      'Hari Setiadi, S.Si., M.Si.',
      'hari.setiadi@bps.go.id',
      'Direktur Diseminasi Statistik',
    ],
    'Direktorat Diseminasi Statistik - BPS RI',
  ),
  pimpinan(
    [
      '197808272003122005',
      'Dr. Novi Ambarwati, S.ST., M.Sc.',
      'novi.ambarwati@bps.go.id',
      'Direktur Pengembangan Metodologi Sensus dan Survei',
    ],
    'Direktorat Pengembangan Metodologi Sensus dan Survei - BPS RI',
  ),
  pimpinan(
    [
      '197403032000031006',
      'Darmawan Saputra, S.Psi., M.Pd.',
      'darmawan.saputra@bps.go.id',
      'Kepala Pusat Pendidikan dan Pelatihan',
    ],
    'Pusat Pendidikan dan Pelatihan - BPS RI',
  ),
];
