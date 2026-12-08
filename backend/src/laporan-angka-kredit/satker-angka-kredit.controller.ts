import { Controller, Get, Param, Query, type StreamableFile } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { pdfResponse, PrivatePdf } from '../files/pdf-response';
import type { User } from '../generated/prisma/client';
import type { ListQuery } from '../usulan/usulan-list.service';
import { UsulanPolicy } from '../usulan/usulan.policy';
import {
  LaporanAngkaKreditService,
  type LaporanReviewDetail,
  type LaporanReviewList,
} from './laporan-angka-kredit.service';

/** Pelaporan Angka Kredit of the pegawai in scope (FR-SATKER-8), read-only for Admin Provinsi. */
@Roles('admin_satker')
@Controller('satker/angka-kredit')
export class SatkerAngkaKreditController {
  constructor(
    private readonly laporan: LaporanAngkaKreditService,
    private readonly policy: UsulanPolicy,
  ) {}

  @Get()
  index(@CurrentUser() admin: User, @Query() query: ListQuery): Promise<LaporanReviewList> {
    return this.laporan.list(query, this.policy.inScopeOf(admin));
  }

  @Get(':id')
  show(@CurrentUser() admin: User, @Param('id') id: string): Promise<LaporanReviewDetail> {
    return this.laporan.detail(id, this.policy.inScopeOf(admin));
  }

  @Get(':id/bukti')
  @PrivatePdf()
  async bukti(
    @CurrentUser() admin: User,
    @Param('id') id: string,
    @Query('mode') mode?: string,
  ): Promise<StreamableFile> {
    const { name, ...stored } = await this.laporan.bukti(id, this.policy.inScopeOf(admin));
    return pdfResponse(stored, mode, name);
  }
}
