import { Controller, Get } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsulanTrackerService, type TrackerDetail } from './usulan-tracker.service';
import { UsulanPolicy } from './usulan.policy';

interface PelacakanView {
  detail: TrackerDetail | null;
  /** Show the way to Pengajuan in perbaikan: only for the submitter (FR-SATKER-13). */
  canFix: boolean;
  /** Why `detail` is null: own unsent draft, nothing yet but may submit, or cannot submit. */
  empty: 'draft' | 'can_submit' | 'cannot_submit' | null;
}

/** Pelacakan Status of the pegawai: the latest submitted proposal (PRD 5.4). */
@Roles('pegawai')
@Controller('pelacakan')
export class PelacakanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly tracker: UsulanTrackerService,
  ) {}

  @Get()
  async show(@CurrentUser() user: User): Promise<PelacakanView> {
    const canSubmit = (await this.policy.submitDenied(user)) === null;
    const usulan = await this.prisma.usulan.findFirst({
      where: { userId: user.id, statusKey: { not: null } },
      orderBy: { id: 'desc' },
    });
    if (usulan) {
      return {
        detail: await this.tracker.detail(usulan.id),
        canFix: canSubmit && usulan.submittedById === user.id,
        empty: null,
      };
    }

    // A draft prepared by an Admin Satker stays hidden until it is sent
    const ownDrafts = await this.prisma.usulan.count({
      where: { userId: user.id, statusKey: null, submittedById: user.id },
    });
    return {
      detail: null,
      canFix: false,
      empty: ownDrafts > 0 ? 'draft' : canSubmit ? 'can_submit' : 'cannot_submit',
    };
  }
}
