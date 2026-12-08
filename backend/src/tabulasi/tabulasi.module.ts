import { Module } from '@nestjs/common';
import { TabulasiController } from './tabulasi.controller';
import { TabulasiService } from './tabulasi.service';

@Module({
  controllers: [TabulasiController],
  providers: [TabulasiService],
  exports: [TabulasiService],
})
export class TabulasiModule {}
