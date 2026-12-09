import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import { Roles } from '../common/decorators';
import { contentDisposition } from '../files/content-disposition';
import type { ListQuery } from '../usulan/usulan-list.service';
import { TabulasiService, tabulasiCsv, type Tabulasi } from './tabulasi.service';

/** Tabulasi: rekap usulan per satker, with the same table as CSV. */
@Roles('tim_jf', 'super_admin', 'pimpinan')
@Controller('tabulasi')
export class TabulasiController {
  constructor(private readonly tabulasi: TabulasiService) {}

  /** `jf` and `tahun` (of `submittedAt`); unknown values are ignored. */
  @Get()
  index(@Query() query: ListQuery): Promise<Tabulasi> {
    return this.tabulasi.tabulasi(query);
  }

  @Get('ekspor')
  @Header('Cache-Control', 'private, no-store')
  async ekspor(@Query() query: ListQuery): Promise<StreamableFile> {
    const tabel = await this.tabulasi.tabulasi(query);
    const name = ['tabulasi-usulan', tabel.tahun, tabel.jf]
      .filter((part) => part !== null)
      .join('-')
      .replace(/[^\w-]+/g, '-');
    return new StreamableFile(Buffer.from(tabulasiCsv(tabel), 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: contentDisposition('attachment', `${name}.csv`),
    });
  }
}
