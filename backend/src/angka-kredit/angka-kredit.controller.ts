import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
  type StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { UploadThrottlerGuard } from '../common/upload-throttler.guard';
import { pdfResponse, PrivatePdf } from '../files/pdf-response';
import { UploadedPdfs, type PdfUploads } from '../files/pdf-upload.interceptor';
import type { User } from '../generated/prisma/client';
import { LaporanAngkaKreditDto } from './angka-kredit.dto';
import {
  AngkaKreditService,
  buktiUpload,
  type AngkaKreditNilai,
  type AngkaKreditView,
  type LaporanItem,
} from './angka-kredit.service';

/** Pelaporan Angka Kredit, for every pegawai, Pusat and Daerah. */
@Roles('pegawai')
@Controller('angka-kredit')
export class AngkaKreditController {
  constructor(private readonly angkaKredit: AngkaKreditService) {}

  @Get()
  show(@CurrentUser() user: User): Promise<AngkaKreditView> {
    return this.angkaKredit.view(user);
  }

  /** A failed sync is a warning, not an error: the stored value stays. */
  @Post('sinkron')
  @HttpCode(200)
  sync(
    @CurrentUser() user: User,
  ): Promise<{ ok: boolean; message: string; angkaKredit: AngkaKreditNilai | null }> {
    return this.angkaKredit.sync(user);
  }

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(buktiUpload)
  @Post('laporan')
  @HttpCode(200)
  async kirim(
    @CurrentUser() user: User,
    @Body() dto: LaporanAngkaKreditDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<{ message: string; laporan: LaporanItem }> {
    const laporan = await this.angkaKredit.kirim(user, dto, uploads);
    return { message: `Laporan angka kredit tahun ${laporan.tahun} berhasil dikirim.`, laporan };
  }

  /** A report marked Perlu Perbaikan, with a new proof. */
  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(buktiUpload)
  @Post('laporan/:tahun/kirim-ulang')
  @HttpCode(200)
  async kirimUlang(
    @CurrentUser() user: User,
    @Param('tahun') tahun: string,
    @Body() dto: LaporanAngkaKreditDto,
    @UploadedPdfs() uploads: PdfUploads,
  ): Promise<{ message: string; laporan: LaporanItem }> {
    const laporan = await this.angkaKredit.kirimUlang(user, tahun, dto, uploads);
    return {
      message: `Laporan angka kredit tahun ${laporan.tahun} berhasil dikirim ulang.`,
      laporan,
    };
  }

  @Get('laporan/:tahun/bukti')
  @PrivatePdf()
  async bukti(
    @CurrentUser() user: User,
    @Param('tahun') tahun: string,
    @Query('mode') mode?: string,
  ): Promise<StreamableFile> {
    const { name, ...stored } = await this.angkaKredit.bukti(user, tahun);
    return pdfResponse(stored, mode, name);
  }
}
