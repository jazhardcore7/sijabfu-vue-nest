import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  UnprocessableEntityException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { UploadThrottlerGuard } from '../common/upload-throttler.guard';
import { UploadedPdfs, type PdfUploads } from '../files/pdf-upload.interceptor';
import type { User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SimpegService } from '../simpeg/simpeg.service';
import { UsulanFormDto } from './dto/usulan-form.dto';
import { PengajuanGuard } from './pengajuan.guard';
import {
  berkasUpload,
  notEditable,
  UsulanFormService,
  type UsulanFormView,
} from './usulan-form.service';
import { UsulanStateMachine } from './usulan-state-machine';
import { isEditable, UsulanPolicy } from './usulan.policy';

interface PengajuanView extends UsulanFormView {
  /** An Admin Satker submitted it: read-only here (FR-PU-6). */
  submittedByOther: boolean;
  /** The previous proposal is selesai, so a new one may start. */
  previousSelesai: boolean;
}

/** Pengajuan Usulan by the pegawai (PRD 5.3). */
@Roles('pegawai')
@UseGuards(PengajuanGuard)
@Controller('pengajuan')
export class PengajuanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly form: UsulanFormService,
    private readonly stateMachine: UsulanStateMachine,
    private readonly simpeg: SimpegService,
  ) {}

  @Get()
  async show(@CurrentUser() user: User): Promise<PengajuanView> {
    const usulan = await this.policy.activeFor(user.id);
    return {
      ...(await this.form.view(usulan, user, user)),
      submittedByOther: usulan !== null && usulan.submittedById !== user.id,
      previousSelesai:
        usulan === null && (await this.prisma.usulan.count({ where: { userId: user.id } })) > 0,
    };
  }

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(berkasUpload)
  @Post()
  @HttpCode(200)
  async store(
    @CurrentUser() user: User,
    @Body() dto: UsulanFormDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<{ message: string }> {
    const usulan = await this.policy.activeFor(user.id);
    if (usulan) {
      assertSubmitter(usulan, user);
      if (!isEditable(usulan)) throw notEditable(user, user);
    }

    await this.form.store(usulan, user, user, dto, uploads);
    return {
      message:
        dto.aksi === 'kirim'
          ? 'Usulan berhasil dikirim! Pantau statusnya di halaman ini.'
          : 'Data dan berkas usulan berhasil disimpan.',
    };
  }

  /** FR-PU-5 */
  @Post('kirim-ulang')
  @HttpCode(200)
  async resubmit(@CurrentUser() user: User): Promise<{ message: string }> {
    const usulan = await this.policy.activeFor(user.id);
    if (usulan) assertSubmitter(usulan, user);
    if (usulan?.statusKey !== 'perbaikan') {
      throw new UnprocessableEntityException(
        'Kirim ulang hanya dapat dilakukan saat status Perbaikan.',
      );
    }

    await this.stateMachine.resubmit(usulan, user);
    return { message: 'Usulan berhasil dikirim ulang dan menunggu verifikasi.' };
  }

  /** FR-PU-1. A failed sync is a warning, not an error: the form keeps working. */
  @Post('sinkron')
  @HttpCode(200)
  async sync(
    @CurrentUser() user: User,
  ): Promise<{ ok: boolean; message: string; unitKerja: string | null }> {
    const { ok, message, user: synced } = await this.simpeg.syncUser(user);
    return { ok, message, unitKerja: synced.unitKerja };
  }
}

function assertSubmitter(usulan: Usulan, user: User): void {
  if (usulan.submittedById !== user.id) {
    throw new ForbiddenException('Hanya pengaju usulan yang dapat melakukan tindakan ini.');
  }
}
