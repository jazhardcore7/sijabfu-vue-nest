import type { Role } from '../stores/auth';
import type { PageMeta } from './staff';

export type SatkerTipe = 'pusat' | 'provinsi' | 'kabkota';

interface Option {
  value: string;
  label: string;
}

export type UserFilters = Record<'role' | 'satker' | 'provinsi', Option[]>;

export interface UserItem {
  id: number;
  name: string;
  nip: string;
  email: string;
  role: Role;
  roleLabel: string;
  isActive: boolean;
  satkerTipe: SatkerTipe | null;
  satkerLabel: string | null;
  satkerKode: string | null;
  provinsiKode: string | null;
  provinsi: string | null;
}

/** GET admin/users */
export interface UserListData {
  data: UserItem[];
  meta: PageMeta;
  filters: UserFilters;
  satkerMissing: number;
}

/** POST admin/users (stage 3). Satker fields as in Daftar User; the server reads the code. */
export interface NewUser {
  nip: string;
  name: string;
  email: string;
  role: Role | '';
  jabatan: string;
  unitKerja: string;
  satkerTipe: SatkerTipe | '';
  satkerKode: string;
  provinsiKode: string;
}
