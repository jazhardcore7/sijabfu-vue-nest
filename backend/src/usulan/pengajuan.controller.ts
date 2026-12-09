import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Post,
  UnprocessableEntityException,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { statusLabel, type StatusKey } from '../common/domain';
import { UploadThrottlerGuard } from '../common/upload-throttler.guard';
import { UploadedPdfs, type PdfUploads } from '../files/pdf-upload.interceptor';
import type { User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SimpegService } from '../simpeg/simpeg.service';
import { UsulanFormDto } from './dto/usulan-form.dto';
import { PengajuanGuard } from './pengajuan.guard';
import { notFound } from './satker.service';
import {
  berkasUpload,
  notEditable,
  UsulanFormService,
  type UsulanFormView,
} from './usulan-form.service';
import { UsulanStateMachine } from './usulan-state-machine';
import { isEditable, UsulanPolicy } from './usulan.policy';

interface PengajuanView extends UsulanFormView {
  /** Null for a new proposal. */
  id: number | null;
  /** An Admin Satker submitted it: read-only here (FR-PU-6). */
  submittedByOther: boolean;
}

interface PengajuanList {
  data: {
    id: number;
    statusKey: StatusKey | null;
    statusLabel: string;
    jabatanFungsional: string;
    jenisUsulan: string;
    nomorSurat: string;
    updatedAt: Date;
    /** Draft or perbaikan, submitted by the pegawai: it opens as a form. */
    editable: boolean;
    submittedByOther: boolean;
  }[];
  /** Only Pegawai Pusat start new proposals (FR-SATKER-7). */
  canCreate: boolean;
}

interface SavedUsulan {
  id: number;
  message: string;
}

/**
 * Pengajuan Usulan by the pegawai (PRD 5.3). A pegawai may have many proposals at once, but not two
 * open ones for the same JF and jenis (FR-PU-6).
 */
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

  /** Own proposals, recently updated first. A draft of an Admin Satker stays hidden until sent. */
  @Get()
  async index(@CurrentUser() user: User): Promise<PengajuanList> {
    const rows = await this.prisma.usulan.findMany({
      where: { userId: user.id, OR: [{ submittedById: user.id }, { statusKey: { not: null } }] },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
    return {
      data: rows.map((row) => ({
        id: row.id,
        statusKey: row.statusKey as StatusKey | null,
        statusLabel: statusLabel(row.statusKey),
        jabatanFungsional: row.jabatanFungsional,
        jenisUsulan: row.jenisUsulan,
        nomorSurat: row.nomorSurat,
        updatedAt: row.updatedAt,
        editable: isEditable(row) && row.submittedById === user.id,
        submittedByOther: row.submittedById !== user.id,
      })),
      canCreate: this.policy.createDenied(user) === null,
    };
  }

  /** Empty form for a new proposal. */
  @Get('baru')
  async create(@CurrentUser() user: User): Promise<PengajuanView> {
    assertMayCreate(this.policy, user);
    return { ...(await this.form.view(null, user, user)), id: null, submittedByOther: false };
  }

  @Get(':id')
  async show(@CurrentUser() user: User, @Param('id') id: string): Promise<PengajuanView> {
    const usulan = await this.own(id, user);
    return {
      ...(await this.form.view(usulan, user, user)),
      id: usulan.id,
      submittedByOther: usulan.submittedById !== user.id,
    };
  }

  /** A new proposal. "Kirim" sends it after the save (FR-PU-4). */
  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(berkasUpload)
  @Post()
  @HttpCode(200)
  async store(
    @CurrentUser() user: User,
    @Body() dto: UsulanFormDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<SavedUsulan> {
    assertMayCreate(this.policy, user);
    return saved(await this.form.store(null, user, user, dto, uploads), dto);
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

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(berkasUpload)
  @Post(':id')
  @HttpCode(200)
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UsulanFormDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<SavedUsulan> {
    const usulan = await this.own(id, user);
    assertSubmitter(usulan, user);
    if (!isEditable(usulan)) throw notEditable(user, user);
    return saved(await this.form.store(usulan, user, user, dto, uploads), dto);
  }

  /** FR-PU-5 */
  @Post(':id/kirim-ulang')
  @HttpCode(200)
  async resubmit(@CurrentUser() user: User, @Param('id') id: string): Promise<{ message: string }> {
    const usulan = await this.own(id, user);
    assertSubmitter(usulan, user);
    if (usulan.statusKey !== 'perbaikan') {
      throw new UnprocessableEntityException(
        'Kirim ulang hanya dapat dilakukan saat status Perbaikan.',
      );
    }

    await this.stateMachine.resubmit(usulan, user);
    return { message: 'Usulan berhasil dikirim ulang dan menunggu verifikasi.' };
  }

  /** A proposal of this pegawai that they may see; 404 otherwise, also for another's proposal. */
  private async own(id: string, user: User): Promise<Usulan> {
    const usulan = /^\d{1,9}$/.test(id)
      ? await this.prisma.usulan.findFirst({ where: { id: Number(id), userId: user.id } })
      : null;
    if (!usulan || !this.policy.canView(user, usulan)) throw notFound();
    return usulan;
  }
}

function assertMayCreate(policy: UsulanPolicy, user: User): void {
  const denied = policy.createDenied(user);
  if (denied) throw new ForbiddenException(denied);
}

function assertSubmitter(usulan: Usulan, user: User): void {
  if (usulan.submittedById !== user.id) {
    throw new ForbiddenException('Hanya pengaju usulan yang dapat melakukan tindakan ini.');
  }
}

function saved({ id }: Usulan, { aksi }: UsulanFormDto): SavedUsulan {
  return {
    id,
    message:
      aksi === 'kirim'
        ? 'Usulan berhasil dikirim! Pantau statusnya di Pelacakan Status.'
        : 'Data dan berkas usulan berhasil disimpan.',
  };
}
