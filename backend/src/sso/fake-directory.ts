import { DUMMY_ACCOUNTS } from './dummy-accounts';

/**
 * FICTIONAL directory for the "fake" SSO and SIMPEG drivers (FR-USR-3): the ten demo people, then
 * every dummy account (stage 3), so "Sinkron SIMPEG" finds them too.
 * satkerKode: BPS area code, 4 digits (0000 Pusat, xx00 Provinsi, otherwise Kabupaten/Kota).
 * Siti has no satker code on purpose; "Tanpa Satker" stands for a new user without satker data.
 */
export interface FakePerson {
  nip: string;
  ssoId: string;
  name: string;
  email: string;
  jabatan: string;
  unitKerja: string | null;
  satkerKode?: string;
}

const DEMO_PEOPLE: readonly FakePerson[] = [
  {
    nip: '198501012010011001',
    ssoId: 'fake-sso-0001',
    name: 'Admin Tim Kerja (PIC)',
    email: 'admin.jf@bps.go.id',
    jabatan: 'PIC Pembinaan Jabatan Fungsional',
    unitKerja: 'Biro SDM - BPS RI',
    satkerKode: '0000',
  },
  {
    nip: '198001012005011001',
    ssoId: 'fake-sso-0002',
    name: 'Super Admin SIGMA JF',
    email: 'superadmin.jf@bps.go.id',
    jabatan: 'Super Admin Pembinaan Jabatan Fungsional',
    unitKerja: 'Biro SDM - BPS RI',
    satkerKode: '0000',
  },
  {
    nip: '199505152020121002',
    ssoId: 'fake-sso-0003',
    name: 'Budi Pratama, S.Tr.Stat.',
    email: 'budi.pratama@bps.go.id',
    jabatan: 'Statistisi Ahli Pertama',
    unitKerja: 'BPS RI Pusat',
    satkerKode: '0000',
  },
  {
    nip: '199808182022032005',
    ssoId: 'fake-sso-0004',
    name: 'Siti Rahmawati, S.Tr.Stat.',
    email: 'siti.rahmawati@bps.go.id',
    jabatan: 'Statistisi Ahli Pertama',
    unitKerja: 'BPS Provinsi DKI Jakarta',
  },
  {
    nip: '200001012024011001',
    ssoId: 'fake-sso-0005',
    name: 'Contoh Pegawai Fiktif Satu',
    email: 'fiktif.satu@example.test',
    jabatan: 'Pranata Komputer Ahli Pertama',
    unitKerja: 'BPS Provinsi Contoh',
    satkerKode: '3200',
  },
  {
    nip: '200002022024012002',
    ssoId: 'fake-sso-0006',
    name: 'Contoh Pegawai Fiktif Dua',
    email: 'fiktif.dua@example.test',
    jabatan: 'Statistisi Ahli Muda',
    unitKerja: 'BPS Kabupaten Contoh',
    satkerKode: '3273',
  },
  {
    nip: '199001012015011001',
    ssoId: 'fake-sso-0007',
    name: 'Contoh Admin Satker Provinsi',
    email: 'admin.satker@example.test',
    jabatan: 'Pranata SDM Aparatur Ahli Muda',
    unitKerja: 'BPS Provinsi Contoh',
    satkerKode: '3200',
  },
  {
    nip: '200003032024013003',
    ssoId: 'fake-sso-0008',
    name: 'Contoh Pegawai Provinsi Lain',
    email: 'fiktif.tiga@example.test',
    jabatan: 'Statistisi Ahli Pertama',
    unitKerja: 'BPS Provinsi Contoh Lain',
    satkerKode: '3300',
  },
  {
    nip: '200004042024014004',
    ssoId: 'fake-sso-0009',
    name: 'Contoh Pegawai Tanpa Satker',
    email: 'fiktif.empat@example.test',
    jabatan: 'Statistisi Ahli Pertama',
    unitKerja: null,
  },
  {
    nip: '199606162021011003',
    ssoId: 'fake-sso-0010',
    name: 'Andi Wijaya, S.Tr.Stat.',
    email: 'andi.wijaya@bps.go.id',
    jabatan: 'Statistisi Ahli Pertama',
    unitKerja: 'BPS RI Pusat',
    satkerKode: '0000',
  },
];

/** NIPs of the ten demo people; Tim Kerja shows only the dummy team members. */
export const DEMO_NIPS: readonly string[] = DEMO_PEOPLE.map((person) => person.nip);

export const FAKE_DIRECTORY: readonly FakePerson[] = [
  ...DEMO_PEOPLE,
  ...DUMMY_ACCOUNTS.map((account, i) => ({
    nip: account.nip,
    ssoId: `fake-sso-${String(DEMO_PEOPLE.length + i + 1).padStart(4, '0')}`,
    name: account.name,
    email: account.email,
    jabatan: account.jabatan,
    unitKerja: account.unitKerja,
    ...(account.satkerKode ? { satkerKode: account.satkerKode } : {}),
  })),
];
