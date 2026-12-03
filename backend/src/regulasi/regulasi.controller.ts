import { Controller, Get, Param, Query, type StreamableFile } from '@nestjs/common';
import { pdfResponse, PrivatePdf } from '../files/pdf-response';
import { RegulasiService, type RegulasiGroup } from './regulasi.service';

/** Regulations for every role (FR-REG-1). */
@Controller('regulasi')
export class RegulasiController {
  constructor(private readonly regulasi: RegulasiService) {}

  @Get()
  async index(@Query('q') q?: unknown): Promise<{ data: RegulasiGroup[] }> {
    return { data: await this.regulasi.grouped(q) };
  }

  @Get(':id/file')
  @PrivatePdf()
  async file(@Param('id') id: string, @Query('mode') mode?: string): Promise<StreamableFile> {
    const { stored, name } = await this.regulasi.file(id);
    return pdfResponse(stored, mode, name);
  }
}
