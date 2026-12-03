import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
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
import { SatkerUsulanDto, UsulanFormDto } from './dto/usulan-form.dto';
import { OwnUsulan, OwnUsulanGuard } from './own-usulan.guard';
import { SatkerService, type OwnUsulanList, type SatkerFormView } from './satker.service';
import { berkasUpload, notEditable, UsulanFormService } from './usulan-form.service';
import type { ListQuery } from './usulan-list.service';
import { UsulanStateMachine } from './usulan-state-machine';
import { isEditable } from './usulan.policy';

interface SavedUsulan {
  id: number;
  message: string;
}

/**
 * Pengajuan Usulan by an Admin Satker (FR-SATKER-8 to FR-SATKER-12). The scope counts when a proposal
 * is created; after that its submitter finishes it, also when the pegawai has left the scope.
 */
@Roles('admin_satker')
@Controller('satker/usulan')
export class SatkerUsulanController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly satker: SatkerService,
    private readonly form: UsulanFormService,
    private readonly stateMachine: UsulanStateMachine,
  ) {}

  @Get()
  index(@CurrentUser() admin: User, @Query() query: ListQuery): Promise<OwnUsulanList> {
    return this.satker.list(query, admin);
  }

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(berkasUpload)
  @Post()
  @HttpCode(200)
  async create(
    @CurrentUser() admin: User,
    @Body() dto: SatkerUsulanDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<SavedUsulan> {
    const pegawai = await this.satker.pegawaiInScope(dto.pegawaiId, admin);
    return saved(await this.form.store(null, pegawai, admin, dto, uploads), dto);
  }

  @UseGuards(OwnUsulanGuard)
  @Get(':id')
  async show(@CurrentUser() admin: User, @OwnUsulan() usulan: Usulan): Promise<SatkerFormView> {
    const pegawai = await this.pegawaiOf(usulan);
    return {
      ...(await this.form.view(usulan, pegawai, admin)),
      id: usulan.id,
      pegawaiId: pegawai.id,
    };
  }

  @UseGuards(OwnUsulanGuard, UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(berkasUpload)
  @Post(':id')
  @HttpCode(200)
  async update(
    @CurrentUser() admin: User,
    @OwnUsulan() usulan: Usulan,
    @Body() dto: UsulanFormDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<SavedUsulan> {
    const pegawai = await this.pegawaiOf(usulan);
    if (!isEditable(usulan)) throw notEditable(pegawai, admin);
    return saved(await this.form.store(usulan, pegawai, admin, dto, uploads), dto);
  }

  /** FR-SATKER-11 */
  @UseGuards(OwnUsulanGuard)
  @Post(':id/kirim-ulang')
  @HttpCode(200)
  async resubmit(
    @CurrentUser() admin: User,
    @OwnUsulan() usulan: Usulan,
  ): Promise<{ message: string }> {
    if (usulan.statusKey !== 'perbaikan') {
      throw new UnprocessableEntityException(
        'Kirim ulang hanya dapat dilakukan saat status Perbaikan.',
      );
    }
    await this.stateMachine.resubmit(usulan, admin);
    return {
      message: `Usulan ${usulan.namaLengkap} berhasil dikirim ulang dan menunggu verifikasi.`,
    };
  }

  private pegawaiOf(usulan: Usulan): Promise<User> {
    return this.prisma.user.findUniqueOrThrow({ where: { id: usulan.userId } });
  }
}

function saved({ id, namaLengkap }: Usulan, { aksi }: UsulanFormDto): SavedUsulan {
  return {
    id,
    message:
      aksi === 'kirim'
        ? `Usulan ${namaLengkap} berhasil dikirim dan menunggu verifikasi.`
        : 'Data dan berkas usulan berhasil disimpan.',
  };
}
