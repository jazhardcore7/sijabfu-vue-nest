import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { FilesModule } from './files/files.module';
import { PrismaModule } from './prisma/prisma.module';
import { RegulasiModule } from './regulasi/regulasi.module';
import { TimKerjaModule } from './tim-kerja/tim-kerja.module';

@Module({
  imports: [PrismaModule, AuthModule, FilesModule, RegulasiModule, TimKerjaModule, ChatModule],
})
export class AppModule {}
