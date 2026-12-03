import { Module } from '@nestjs/common';
import { FileStorageModule } from '../files/file-storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SimpegModule } from '../simpeg/simpeg.module';
import { MonitoringController } from './monitoring.controller';
import { PelacakanController } from './pelacakan.controller';
import { PengajuanController } from './pengajuan.controller';
import { SatkerPegawaiController } from './satker-pegawai.controller';
import { SatkerPelacakanController } from './satker-pelacakan.controller';
import { SatkerUsulanController } from './satker-usulan.controller';
import { SatkerService } from './satker.service';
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
    SatkerPegawaiController,
    SatkerUsulanController,
    SatkerPelacakanController,
  ],
  providers: [
    SatkerService,
    UsulanFormService,
    UsulanListService,
    UsulanPolicy,
    UsulanStateMachine,
    UsulanTrackerService,
  ],
  exports: [UsulanListService, UsulanPolicy, UsulanStateMachine],
})
export class UsulanModule {}
