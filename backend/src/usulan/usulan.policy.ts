import { Injectable } from '@nestjs/common';
import {
  isStaff,
  SATKER_LABELS,
  type Role,
  type SatkerTipe,
  type StatusKey,
} from '../common/domain';
import type { Prisma, User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ROLE_DITOLAK = 'Akses ditolak: halaman ini tidak tersedia untuk role Anda.';
const PEGAWAI_DAERAH =
  'Pegawai satuan kerja Provinsi atau Kabupaten/Kota tidak dapat mengajukan usulan sendiri. Usulan diajukan oleh Admin Satuan Kerja Provinsi; pantau progresnya di menu Pelacakan Status.';
const SATKER_KOSONG = 'Data satuan kerja Anda belum diisi. Hubungi Super Admin.';

/** A proposal that is not selesai yet; drafts count. SQL `<> 'selesai'` alone skips the drafts. */
export const BELUM_SELESAI: Prisma.UsulanWhereInput = {
  OR: [{ statusKey: null }, { statusKey: { not: 'selesai' satisfies StatusKey } }],
};

@Injectable()
export class UsulanPolicy {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Why this user may not use Pengajuan Usulan for themselves, or null when they may. Pegawai Pusat
   * may (FR-SATKER-7). Pegawai Daerah or without satker only to finish a proposal they submitted
   * that is not selesai (FR-SATKER-6).
   */
  async submitDenied(user: User): Promise<string | null> {
    if (user.role !== 'pegawai') return ROLE_DITOLAK;
    if (user.satkerTipe === 'pusat') return null;

    const own = await this.prisma.usulan.count({
      where: { userId: user.id, submittedById: user.id, ...BELUM_SELESAI },
    });
    if (own > 0) return null;
    return this.createDenied(user);
  }

  /** Why this user may not start a new proposal for themselves: only Pegawai Pusat may. */
  createDenied(user: User): string | null {
    if (user.role !== 'pegawai') return ROLE_DITOLAK;
    if (user.satkerTipe === 'pusat') return null;
    return user.satkerTipe !== null && Object.hasOwn(SATKER_LABELS, user.satkerTipe)
      ? PEGAWAI_DAERAH
      : SATKER_KOSONG;
  }

  /**
   * The pegawai an Admin Satker may pick, create a proposal for and sync (FR-SATKER-8): active, Daerah,
   * same province. No match for an Admin without a province.
   */
  inScopeOf(admin: User): Prisma.UserWhereInput {
    return {
      role: 'pegawai' satisfies Role,
      isActive: true,
      satkerTipe: { in: ['provinsi', 'kabkota'] satisfies SatkerTipe[] },
      provinsiKode: { equals: admin.provinsiKode || null, not: null },
    };
  }

  /** FR-PU-6: proposals of the pegawai that are not selesai, drafts included. Many may run at once. */
  activeCount(pegawaiId: number): Promise<number> {
    return this.prisma.usulan.count({ where: { userId: pegawaiId, ...BELUM_SELESAI } });
  }

  /**
   * Staff, the submitter, or the proposed pegawai; the last one not while an Admin Satker's draft is
   * unsent (PRD 13.7).
   */
  canView(user: User, usulan: Usulan): boolean {
    if (isStaff(user.role) || usulan.submittedById === user.id) return true;
    return usulan.userId === user.id && usulan.statusKey !== null;
  }

  /** FR-PS-4 */
  canOpenSurat(user: User, usulan: Usulan): boolean {
    return isStaff(user.role) || isSuratUnlocked(usulan);
  }

  /** FR-PS-5 */
  canOpenSertifikat(user: User, usulan: Usulan): boolean {
    return isStaff(user.role) || isSertifikatUnlocked(usulan);
  }
}

export function isSuratUnlocked({ statusKey }: Usulan): boolean {
  return statusKey === 'ditetapkan' || statusKey === 'selesai';
}

export function isSertifikatUnlocked({ statusKey }: Usulan): boolean {
  return statusKey === 'selesai';
}

/** Data and files may only change in a draft or in perbaikan (FR-PU-5). */
export function isEditable({ statusKey }: Usulan): boolean {
  return statusKey === null || statusKey === 'perbaikan';
}
