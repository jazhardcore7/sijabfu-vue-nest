import type { BERKAS_PERSYARATAN, Role, SatkerTipe } from '../src/common/domain';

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

export { DUMMY_ACCOUNTS, type DummyAccount } from '../src/sso/dummy-accounts';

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
