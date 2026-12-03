import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { KATEGORI_REGULASI, REGULASI_MAX_MB } from '../common/domain';
import type { PageMeta } from '../common/pagination';
import { UploadThrottlerGuard } from '../common/upload-throttler.guard';
import {
  PdfUploadInterceptor,
  UploadedPdfs,
  type PdfUploads,
} from '../files/pdf-upload.interceptor';
import type { User } from '../generated/prisma/client';
import { RegulasiDto, TAHUN_MIN, tahunMax } from './regulasi.dto';
import { RegulasiService, type RegulasiItem } from './regulasi.service';

interface AdminRegulasiList {
  data: RegulasiItem[];
  meta: PageMeta;
  /** What the form accepts. */
  form: { kategori: readonly string[]; tahunMin: number; tahunMax: number; maxMb: number };
}

/** Kelola Regulasi (FR-REG-2). */
@Roles('tim_jf', 'super_admin')
@Controller('admin/regulasi')
export class AdminRegulasiController {
  constructor(private readonly regulasi: RegulasiService) {}

  @Get()
  async index(@Query() query: Record<string, unknown>): Promise<AdminRegulasiList> {
    return {
      ...(await this.regulasi.page(query.q, query.page)),
      form: {
        kategori: KATEGORI_REGULASI,
        tahunMin: TAHUN_MIN,
        tahunMax: tahunMax(),
        maxMb: REGULASI_MAX_MB,
      },
    };
  }

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(new PdfUploadInterceptor(['file'], REGULASI_MAX_MB, 'file regulasi'))
  @Post()
  @HttpCode(200)
  async create(
    @CurrentUser() user: User,
    @Body() dto: RegulasiDto,
    @UploadedPdfs() { file }: PdfUploads,
  ): Promise<{ message: string }> {
    await this.regulasi.create(dto, file, user);
    return { message: 'Regulasi berhasil diunggah.' };
  }

  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(new PdfUploadInterceptor(['file'], REGULASI_MAX_MB, 'file regulasi'))
  @Put(':id')
  async update(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: RegulasiDto,
    @UploadedPdfs() { file }: PdfUploads,
  ): Promise<{ message: string }> {
    await this.regulasi.update(id, dto, file, user);
    return { message: 'Regulasi berhasil diperbarui.' };
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ message: string }> {
    await this.regulasi.remove(id);
    return { message: 'Regulasi berhasil dihapus.' };
  }
}
