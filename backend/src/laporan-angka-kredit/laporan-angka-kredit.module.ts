import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LaporanAngkaKreditController } from './laporan-angka-kredit.controller';
import { LaporanAngkaKreditService } from './laporan-angka-kredit.service';

@Module({
  imports: [FileStorageModule, NotificationsModule],
  controllers: [LaporanAngkaKreditController],
  providers: [LaporanAngkaKreditService],
})
export class LaporanAngkaKreditModule {}
