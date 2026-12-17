import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { statusLabel, type StatusKey } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { notFound } from './satker.service';
import { PROGRESS, UsulanTrackerService, type TrackerDetail } from './usulan-tracker.service';
import { UsulanPolicy } from './usulan.policy';

interface PelacakanList {
  /** Every sent proposal of the pegawai, also those of an Admin Satker; newest sent first. */
  data: {
    id: number;
    statusKey: StatusKey;
    statusLabel: string;
    progress: number;
    jabatanFungsional: string;
    jenisUsulan: string;
    nomorSurat: string;
    submittedAt: Date;
    /** False when an Admin Satker submitted it. */
    diajukanSendiri: boolean;
  }[];
  /** Unsent drafts of the pegawai's own. */
  draf: number;
  /** May start a new proposal (Pegawai Pusat). */
  canSubmit: boolean;
}

interface PelacakanDetail {
  detail: TrackerDetail;
  /** Show the way to Pengajuan in perbaikan: only for the submitter (FR-SATKER-13). */
  canFix: boolean;
}

/** Pelacakan Status of the pegawai: every sent proposal, each with its tracker (PRD 5.4). */
@Roles('pegawai')
@Controller('pelacakan')
export class PelacakanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly tracker: UsulanTrackerService,
  ) {}

  @Get()
  async index(@CurrentUser() user: User): Promise<PelacakanList> {
    const rows = await this.prisma.usulan.findMany({
      where: { userId: user.id, statusKey: { not: null } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    });
    return {
      data: rows.map((row) => {
        const statusKey = row.statusKey as StatusKey;
        return {
          id: row.id,
          statusKey,
          statusLabel: statusLabel(statusKey),
          progress: PROGRESS[statusKey],
          jabatanFungsional: row.jabatanFungsional,
          jenisUsulan: row.jenisUsulan,
          nomorSurat: row.nomorSurat,
          submittedAt: row.submittedAt ?? row.createdAt,
          diajukanSendiri: row.submittedById === user.id,
        };
      }),
      // A draft prepared by an Admin Satker stays hidden until it is sent
      draf: await this.prisma.usulan.count({
        where: { userId: user.id, statusKey: null, submittedById: user.id },
      }),
      canSubmit: this.policy.createDenied(user) === null,
    };
  }

  @Get(':id')
  async show(@CurrentUser() user: User, @Param('id') id: string): Promise<PelacakanDetail> {
    const usulan = /^\d{1,9}$/.test(id)
      ? await this.prisma.usulan.findFirst({
          where: { id: Number(id), userId: user.id, statusKey: { not: null } },
        })
      : null;
    if (!usulan) throw notFound();
    return {
      detail: await this.tracker.detail(usulan.id),
      canFix: usulan.submittedById === user.id && (await this.policy.submitDenied(user)) === null,
    };
  }
}
