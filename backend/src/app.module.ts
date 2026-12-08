import { Module } from '@nestjs/common';
import { AngkaKreditModule } from './angka-kredit/angka-kredit.module';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { FilesModule } from './files/files.module';
import { LaporanAngkaKreditModule } from './laporan-angka-kredit/laporan-angka-kredit.module';
import { PrismaModule } from './prisma/prisma.module';
import { RegulasiModule } from './regulasi/regulasi.module';
import { TabulasiModule } from './tabulasi/tabulasi.module';
import { TimKerjaModule } from './tim-kerja/tim-kerja.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    FilesModule,
    RegulasiModule,
    TimKerjaModule,
    ChatModule,
    DashboardModule,
    UsersModule,
    AngkaKreditModule,
    LaporanAngkaKreditModule,
    TabulasiModule,
  ],
})
export class AppModule {}
