import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { FilesModule } from './files/files.module';
import { PrismaModule } from './prisma/prisma.module';
import { RegulasiModule } from './regulasi/regulasi.module';

@Module({ imports: [PrismaModule, AuthModule, FilesModule, RegulasiModule] })
export class AppModule {}
