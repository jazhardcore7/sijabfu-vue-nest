import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { BERKAS_PERSYARATAN, type StatusKey } from '../common/domain';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { KeputusanDto, PemeriksaanDto } from './dto/verifikasi.dto';
import { UsulanListService, type ListQuery, type UsulanList } from './usulan-list.service';
import { UsulanStateMachine } from './usulan-state-machine';
import { UsulanTrackerService, type TrackerDetail } from './usulan-tracker.service';

interface VerifikasiView extends Pick<TrackerDetail, 'usulan' | 'logs'> {
  /** Marks and the decision are only possible in verifikasi (FR-VB-3, FR-VB-5). */
  canReview: boolean;
  berkas: {
    key: string;
    label: string;
    file: {
      id: number;
      originalName: string;
      pemeriksaan: string | null;
      catatan: string | null;
    } | null;
  }[];
}

/** Verifikasi Berkas Usulan Pegawai (PRD 5.5). */
@Roles('tim_jf', 'super_admin')
@Controller('verifikasi')
export class VerifikasiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usulanList: UsulanListService,
    private readonly tracker: UsulanTrackerService,
    private readonly stateMachine: UsulanStateMachine,
  ) {}

  @Get()
  index(@Query() query: ListQuery): Promise<UsulanList> {
    return this.usulanList.list(query);
  }

  @Get(':id')
  async show(@Param('id') id: string): Promise<VerifikasiView> {
    const { id: usulanId } = await this.usulanList.findSubmitted(id);
    const { usulan, logs } = await this.tracker.detail(usulanId);
    const files = await this.prisma.usulanBerkas.findMany({ where: { usulanId } });
    return {
      usulan,
      logs,
      canReview: usulan.statusKey === 'verifikasi',
      berkas: Object.entries(BERKAS_PERSYARATAN).map(([key, label]) => {
        const file = files.find((berkas) => berkas.jenisPersyaratan === key);
        return {
          key,
          label,
          file: file
            ? {
                id: file.id,
                originalName: file.originalName,
                pemeriksaan: file.pemeriksaan,
                catatan: file.catatan,
              }
            : null,
        };
      }),
    };
  }

  /** FR-VB-3. Files of another proposal are ignored, as in the Laravel app. */
  @Put(':id/pemeriksaan')
  async review(@Param('id') id: string, @Body() dto: PemeriksaanDto): Promise<{ message: string }> {
    const { id: usulanId } = await this.usulanList.findSubmitted(id);
    await this.prisma.$transaction(async (tx) => {
      const inReview = await tx.usulan.count({
        where: { id: usulanId, statusKey: 'verifikasi' satisfies StatusKey },
      });
      if (inReview === 0) {
        throw new UnprocessableEntityException(
          'Pemeriksaan berkas hanya dapat dilakukan saat status Verifikasi.',
        );
      }
      for (const { id: berkasId, hasil, catatan } of dto.pemeriksaan) {
        await tx.usulanBerkas.updateMany({
          where: { id: berkasId, usulanId },
          data: { pemeriksaan: hasil ?? null, catatan: catatan || null },
        });
      }
    });
    return { message: 'Hasil pemeriksaan berkas berhasil disimpan.' };
  }

  /** FR-VB-4, FR-VB-5 */
  @Post(':id/keputusan')
  @HttpCode(200)
  async decide(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: KeputusanDto,
  ): Promise<{ message: string }> {
    const usulan = await this.usulanList.findSubmitted(id);
    await this.stateMachine.decide(usulan, user, dto.hasil, dto.catatan);
    const label = dto.hasil === 'ms' ? 'MS (Disetujui)' : 'TMS (Perbaikan)';
    return { message: `Keputusan ${label} untuk ${usulan.namaLengkap} berhasil disimpan.` };
  }
}
