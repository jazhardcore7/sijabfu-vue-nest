import type { IconName } from './icons';

export const LINK_RESPONSE =
  'https://docs.google.com/spreadsheets/d/1dummy-response-sijabfu-bps/edit';

interface LinkGroup {
  title: string;
  icon: IconName;
  placeholder: string;
  /** Title, address, description. */
  items: [string, string, string][];
}

/** Copied from the Laravel app, dummy addresses included (PRD 13.9). */
export const LINK_GROUPS: LinkGroup[] = [
  {
    title: 'Link Internal',
    icon: 'home',
    placeholder: '+ Tambah Link Internal (Dummy Slot)',
    items: [
      ['E-TTD BPS', 'https://ettd.bps.go.id', 'Layanan Tanda Tangan Elektronik Resmi BPS'],
      ['SIMPEG BPS', 'https://simpeg.bps.go.id', 'Sistem Informasi Manajemen Kepegawaian'],
      ['PORTAL SDM BPS', 'https://sdm.bps.go.id', 'Layanan Kepegawaian & Biro SDM'],
      ['E-KINERJA BPS', 'https://kinerja.bps.go.id', 'Penilaian Kinerja Pegawai'],
      ['INTRANET BPS', 'https://intranet.bps.go.id', 'Jaringan Portal Internal BPS RI'],
      ['WEB UTAMA BPS', 'https://www.bps.go.id', 'Portal Publik Badan Pusat Statistik'],
    ],
  },
  {
    title: 'Link Eksternal',
    icon: 'link',
    placeholder: '+ Tambah Link Eksternal (Dummy Slot)',
    items: [
      ['SIASN', 'https://siasn.bkn.go.id', 'Sistem Informasi ASN Terintegrasi BKN'],
      ['BKN', 'https://www.bkn.go.id', 'Badan Kepegawaian Negara RI'],
      ['MYASN BKN', 'https://myasn.bkn.go.id', 'Layanan Mandiri Pegawai ASN'],
      ['KEMENPAN-RB', 'https://www.menpan.go.id', 'Kementerian PAN-RB Republik Indonesia'],
      ['JDIHN NASIONAL', 'https://jdihn.go.id', 'Jaringan Dokumentasi & Informasi Hukum'],
      ['PUSAT PEMBINAAN JF', 'https://pusbin.bkn.go.id', 'Pusat Pembinaan Jabatan Fungsional BKN'],
    ],
  },
  {
    title: 'Lainnya',
    icon: 'file-text',
    placeholder: '+ Tambah Link Lainnya (Dummy Slot)',
    items: [
      [
        'TEMPLATE SURAT',
        'https://docs.google.com/document/d/dummy-template-surat-jf/edit',
        'Format Surat Usulan, Pengantar & Rekomendasi',
      ],
      [
        'PERATURAN JF',
        'https://jdih.bps.go.id/dummy-peraturan-jf',
        'Kompilasi Regulasi JF & PermenPAN-RB Terkini',
      ],
      [
        'PENETAPAN JF',
        'https://sijabfu.bps.go.id/dummy-penetapan-jf',
        'Berkas dan SK Penetapan Jabatan Fungsional',
      ],
      [
        'REKOMENDASI JF',
        'https://sijabfu.bps.go.id/dummy-rekomendasi-jf',
        'Dokumen Rekomendasi Formasi & Pengangkatan',
      ],
      [
        'ANALISIS BEBAN KERJA',
        'https://sijabfu.bps.go.id/dummy-abk-jf',
        'Kalkulator & Dokumen ABK JF Satker',
      ],
      [
        'MATRIKS KOMPETENSI',
        'https://sijabfu.bps.go.id/dummy-matriks-kompetensi',
        'Standar Kompetensi Jenjang JF BPS',
      ],
    ],
  },
];
