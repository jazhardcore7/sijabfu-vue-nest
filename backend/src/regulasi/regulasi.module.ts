import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { AdminRegulasiController } from './admin-regulasi.controller';
import { RegulasiController } from './regulasi.controller';
import { RegulasiService } from './regulasi.service';

@Module({
  imports: [FileStorageModule],
  controllers: [RegulasiController, AdminRegulasiController],
  providers: [RegulasiService],
})
export class RegulasiModule {}
