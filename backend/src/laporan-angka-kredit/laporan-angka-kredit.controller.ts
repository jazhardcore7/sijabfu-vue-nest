import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  type StreamableFile,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { pdfResponse, PrivatePdf } from '../files/pdf-response';
import type { User } from '../generated/prisma/client';
import type { ListQuery } from '../usulan/usulan-list.service';
import { ReviewLaporanDto } from './laporan-angka-kredit.dto';
import {
  LaporanAngkaKreditService,
  type LaporanReviewDetail,
  type LaporanReviewList,
} from './laporan-angka-kredit.service';

/** Pelaporan Angka Kredit of every pegawai, for review by Tim Pembinaan JF. */
@Roles('tim_jf', 'super_admin')
@Controller('laporan-angka-kredit')
export class LaporanAngkaKreditController {
  constructor(private readonly laporan: LaporanAngkaKreditService) {}

  @Get()
  index(@Query() query: ListQuery): Promise<LaporanReviewList> {
    return this.laporan.list(query);
  }

  @Get(':id')
  show(@Param('id') id: string): Promise<LaporanReviewDetail> {
    return this.laporan.detail(id);
  }

  @Get(':id/bukti')
  @PrivatePdf()
  async bukti(@Param('id') id: string, @Query('mode') mode?: string): Promise<StreamableFile> {
    const { name, ...stored } = await this.laporan.bukti(id);
    return pdfResponse(stored, mode, name);
  }

  @Post(':id/review')
  @HttpCode(200)
  async review(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: ReviewLaporanDto,
  ): Promise<{ message: string }> {
    const laporan = await this.laporan.review(id, user, dto);
    const hasil = laporan.status === 'diterima' ? 'diterima' : 'dikembalikan untuk perbaikan';
    return { message: `Laporan angka kredit tahun ${laporan.tahun} ${hasil}.` };
  }
}
