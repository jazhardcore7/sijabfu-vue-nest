import { Injectable, NotFoundException } from '@nestjs/common';
import {
  PROVINSI,
  SATKER_LABELS,
  STATUS_LABELS,
  statusLabel,
  type StatusKey,
} from '../common/domain';
import { pageMeta, type PageMeta } from '../common/pagination';
import type { Prisma, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { diajukanOleh } from './usulan-tracker.service';

/** Query string of the staff lists. Unknown values are ignored, as in the Laravel app. */
export type ListQuery = Record<string, unknown>;

export interface FilterOption {
  value: string;
  label: string;
}

export interface UsulanListItem {
  id: number;
  statusKey: StatusKey;
  statusLabel: string;
  hasilVerifikasi: string | null;
  catatan: string | null;
  namaLengkap: string;
  nip: string;
  email: string;
  satuanKerja: string;
  jabatanFungsional: string;
  jenisUsulan: string;
  nomorSurat: string;
  halSurat: string;
  submittedAt: Date;
  diajukanOleh: string;
  hasSurat: boolean;
  hasSertifikat: boolean;
  hasilUkom: string | null;
}

export interface UsulanList {
  data: UsulanListItem[];
  meta: PageMeta;
  filters: Record<'status' | 'satker' | 'provinsi', FilterOption[]>;
}

export const STATUS_OPTIONS: FilterOption[] = Object.entries(STATUS_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const SATKER_OPTIONS: FilterOption[] = Object.entries(SATKER_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const PROVINSI_OPTIONS: FilterOption[] = Object.entries(PROVINSI).map(([value, name]) => ({
  value,
  label: `${value} ${name}`,
}));

const FILTERS: UsulanList['filters'] = {
  status: STATUS_OPTIONS,
  satker: SATKER_OPTIONS,
  provinsi: PROVINSI_OPTIONS,
};

/** Submitted proposals for staff: Verifikasi and Monitoring (FR-VB-1, FR-MON-1, FR-SATKER-18). */
@Injectable()
export class UsulanListService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListQuery): Promise<UsulanList> {
    const where: Prisma.UsulanWhereInput = {
      ...satkerFilter(query),
      ...statusFilter(query),
      ...searchFilter(query),
    };

    const meta = pageMeta(query.page, await this.prisma.usulan.count({ where }));
    const rows = await this.prisma.usulan.findMany({
      where,
      include: { submittedBy: true },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return {
      data: rows.map((row) => ({
        id: row.id,
        statusKey: row.statusKey as StatusKey,
        statusLabel: statusLabel(row.statusKey),
        hasilVerifikasi: row.hasilVerifikasi,
        catatan: row.catatan,
        namaLengkap: row.namaLengkap,
        nip: row.nip,
        email: row.email,
        satuanKerja: row.satuanKerja,
        jabatanFungsional: row.jabatanFungsional,
        jenisUsulan: row.jenisUsulan,
        nomorSurat: row.nomorSurat,
        halSurat: row.halSurat,
        submittedAt: row.submittedAt ?? row.createdAt,
        diajukanOleh: diajukanOleh(row),
        hasSurat: row.suratUsulanPath !== null,
        hasSertifikat: row.sertifikatPath !== null,
        hasilUkom: row.hasilUkom,
      })),
      meta,
      filters: FILTERS,
    };
  }

  /** Proposals per status. Follows the satker and province filters only (FR-MON-1). */
  async counts(query: ListQuery): Promise<Record<StatusKey | 'total', number>> {
    const groups = await this.prisma.usulan.groupBy({
      by: ['statusKey'],
      where: { statusKey: { not: null }, ...satkerFilter(query) },
      _count: true,
    });
    const counts = {
      total: 0,
      verifikasi: 0,
      perbaikan: 0,
      disetujui: 0,
      ditetapkan: 0,
      selesai: 0,
    };
    for (const { statusKey, _count } of groups) {
      counts[statusKey as StatusKey] = _count;
      counts.total += _count;
    }
    return counts;
  }

  /** Drafts do not exist for staff. */
  async findSubmitted(id: string): Promise<Usulan> {
    const usulan = /^\d{1,9}$/.test(id)
      ? await this.prisma.usulan.findUnique({ where: { id: Number(id) } })
      : null;
    if (!usulan || usulan.statusKey === null) {
      throw new NotFoundException('Halaman tidak ditemukan.');
    }
    return usulan;
  }
}

/** Unknown values give every submitted proposal. */
export function statusFilter({ status }: ListQuery): Prisma.UsulanWhereInput {
  return { statusKey: isKey(STATUS_LABELS, status) ? status : { not: null } };
}

/** Part of the NIP or the name. */
export function searchFilter(query: ListQuery): Prisma.UsulanWhereInput {
  const q = searchText(query);
  return q ? { OR: [{ nip: { contains: q } }, { namaLengkap: { contains: q } }] } : {};
}

export function searchText({ q }: ListQuery): string {
  return typeof q === 'string' ? q.trim() : '';
}

/** The current satker of the proposed pegawai (FR-SATKER-18). */
function satkerFilter({ satker, provinsi }: ListQuery): Prisma.UsulanWhereInput {
  return {
    user: {
      ...(isKey(SATKER_LABELS, satker) ? { satkerTipe: satker } : {}),
      ...(isKey(PROVINSI, provinsi) ? { provinsiKode: provinsi } : {}),
    },
  };
}

export function isKey(labels: object, value: unknown): value is string {
  return typeof value === 'string' && Object.hasOwn(labels, value);
}
