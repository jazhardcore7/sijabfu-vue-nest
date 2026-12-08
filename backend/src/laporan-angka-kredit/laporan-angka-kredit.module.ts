import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsulanModule } from '../usulan/usulan.module';
import { LaporanAngkaKreditController } from './laporan-angka-kredit.controller';
import { LaporanAngkaKreditService } from './laporan-angka-kredit.service';
import { SatkerAngkaKreditController } from './satker-angka-kredit.controller';

@Module({
  imports: [FileStorageModule, NotificationsModule, UsulanModule],
  controllers: [LaporanAngkaKreditController, SatkerAngkaKreditController],
  providers: [LaporanAngkaKreditService],
})
export class LaporanAngkaKreditModule {}
