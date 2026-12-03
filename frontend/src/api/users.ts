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

/** GET admin/sso-sync */
export interface SsoSyncData {
  data: {
    id: number;
    startedAt: string;
    finishedAt: string | null;
    createdCount: number;
    updatedCount: number;
    failedCount: number;
    satkerMissingCount: number;
    triggeredBy: string;
    error: string | null;
  }[];
  meta: PageMeta;
  driver: string;
}
