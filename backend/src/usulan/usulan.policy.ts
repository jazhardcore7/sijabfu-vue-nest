import { Injectable } from '@nestjs/common';
import type { StatusKey } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsulanPolicy {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * May this user use Pengajuan Usulan for themselves? Pegawai Pusat may (FR-SATKER-7). Pegawai
   * Daerah or without satker only to finish an active proposal they submitted (FR-SATKER-6).
   */
  async canSubmitOwn(user: User): Promise<boolean> {
    if (user.role !== 'pegawai') return false;
    if (user.satkerTipe === 'pusat') return true;

    // FR-PU-6: the active proposal is the latest one, unless it is selesai
    const latest = await this.prisma.usulan.findFirst({
      where: { userId: user.id },
      orderBy: { id: 'desc' },
    });
    return (
      latest !== null &&
      latest.statusKey !== ('selesai' satisfies StatusKey) &&
      latest.submittedById === user.id
    );
  }
}
