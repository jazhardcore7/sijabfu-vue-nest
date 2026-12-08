import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TabulasiModule } from '../tabulasi/tabulasi.module';
import { UsulanModule } from '../usulan/usulan.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [NotificationsModule, TabulasiModule, UsulanModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
