import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SimpegModule } from '../simpeg/simpeg.module';
import { MonitoringController } from './monitoring.controller';
import { PelacakanController } from './pelacakan.controller';
import { PengajuanController } from './pengajuan.controller';
import { UsulanFormService } from './usulan-form.service';
import { UsulanListService } from './usulan-list.service';
import { UsulanStateMachine } from './usulan-state-machine';
import { UsulanTrackerService } from './usulan-tracker.service';
import { UsulanPolicy } from './usulan.policy';
import { VerifikasiController } from './verifikasi.controller';

@Module({
  imports: [FileStorageModule, NotificationsModule, SimpegModule],
  controllers: [
    PengajuanController,
    PelacakanController,
    VerifikasiController,
    MonitoringController,
  ],
  providers: [
    UsulanFormService,
    UsulanListService,
    UsulanPolicy,
    UsulanStateMachine,
    UsulanTrackerService,
  ],
  exports: [UsulanPolicy, UsulanStateMachine],
})
export class UsulanModule {}
