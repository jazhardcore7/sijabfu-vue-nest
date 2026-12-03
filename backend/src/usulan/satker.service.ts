import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { STATUS_LABELS, statusLabel, type StatusKey } from '../common/domain';
import { pageMeta, type PageMeta } from '../common/pagination';
import type { Prisma, User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UsulanFormView } from './usulan-form.service';
import {
  isKey,
  searchFilter,
  STATUS_OPTIONS,
  statusFilter,
  type FilterOption,
  type ListQuery,
} from './usulan-list.service';
import { PROGRESS } from './usulan-tracker.service';
import { isEditable, UsulanPolicy } from './usulan.policy';

export interface SatkerFormView extends UsulanFormView {
  /** Null for a new proposal. */
  id: number | null;
  pegawaiId: number;
}

interface OwnUsulanItem {
  id: number;
  statusKey: StatusKey | null;
  statusLabel: string;
  namaLengkap: string;
  nip: string;
  satuanKerja: string;
  jabatanFungsional: string;
  jenisUsulan: string;
  editable: boolean;
}

export interface OwnUsulanList<T = OwnUsulanItem> {
  data: T[];
  meta: PageMeta;
  filters: { status: FilterOption[] };
}

export type TrackedUsulanList = OwnUsulanList<
  OwnUsulanItem & { progress: number; submittedAt: Date }
>;

/** What an Admin Satker may work with: pegawai in scope and their own submissions. */
@Injectable()
export class SatkerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
  ) {}

  /** FR-SATKER-8. 404 when there is no such user, 403 when out of scope. */
  async pegawaiInScope(id: string, admin: User): Promise<User> {
    const userId = parseId(id);
    const pegawai = await this.prisma.user.findFirst({
      where: { id: userId, AND: this.policy.inScopeOf(admin) },
    });
    if (pegawai) return pegawai;
    if ((await this.prisma.user.count({ where: { id: userId } })) === 0) throw notFound();
    throw new ForbiddenException('Pegawai ini di luar cakupan satuan kerja Anda.');
  }

  /** FR-SATKER-12. 404 when there is no such proposal, 403 when someone else submitted it. */
  async ownUsulan(id: string, admin: User): Promise<Usulan> {
    const usulan = await this.prisma.usulan.findUnique({ where: { id: parseId(id) } });
    if (!usulan) throw notFound();
    if (usulan.submittedById !== admin.id) {
      throw new ForbiddenException('Hanya pengaju usulan yang dapat melakukan tindakan ini.');
    }
    return usulan;
  }

  /** Drafts included, recently updated first (FR-SATKER-14). */
  async list(query: ListQuery, admin: User): Promise<OwnUsulanList> {
    const { status } = query;
    const { meta, rows } = await this.page(
      query,
      admin,
      status === 'draf'
        ? { statusKey: null }
        : isKey(STATUS_LABELS, status)
          ? { statusKey: status }
          : {},
      [{ updatedAt: 'desc' }, { id: 'desc' }],
    );
    return {
      data: rows.map(toItem),
      meta,
      filters: { status: [{ value: 'draf', label: statusLabel(null) }, ...STATUS_OPTIONS] },
    };
  }

  /** Submitted only, newest sent first (FR-SATKER-14). */
  async tracked(query: ListQuery, admin: User): Promise<TrackedUsulanList> {
    const { meta, rows } = await this.page(query, admin, statusFilter(query), [
      { submittedAt: 'desc' },
      { id: 'desc' },
    ]);
    return {
      data: rows.map((row) => ({
        ...toItem(row),
        progress: PROGRESS[row.statusKey as StatusKey],
        submittedAt: row.submittedAt ?? row.createdAt,
      })),
      meta,
      filters: { status: STATUS_OPTIONS },
    };
  }

  private async page(
    query: ListQuery,
    admin: User,
    status: Prisma.UsulanWhereInput,
    orderBy: Prisma.UsulanOrderByWithRelationInput[],
  ): Promise<{ meta: PageMeta; rows: Usulan[] }> {
    const where = { submittedById: admin.id, ...status, ...searchFilter(query) };
    const meta = pageMeta(query.page, await this.prisma.usulan.count({ where }));
    const rows = await this.prisma.usulan.findMany({
      where,
      orderBy,
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return { meta, rows };
  }
}

function toItem(row: Usulan): OwnUsulanItem {
  return {
    id: row.id,
    statusKey: row.statusKey as StatusKey | null,
    statusLabel: statusLabel(row.statusKey),
    namaLengkap: row.namaLengkap,
    nip: row.nip,
    satuanKerja: row.satuanKerja,
    jabatanFungsional: row.jabatanFungsional,
    jenisUsulan: row.jenisUsulan,
    editable: isEditable(row),
  };
}

function parseId(id: string): number {
  if (!/^\d{1,9}$/.test(id)) throw notFound();
  return Number(id);
}

export function notFound(): NotFoundException {
  return new NotFoundException('Halaman tidak ditemukan.');
}
