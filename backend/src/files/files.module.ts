import { Module } from '@nestjs/common';
import { UsulanModule } from '../usulan/usulan.module';
import { FileStorageModule } from './file-storage.module';
import { FilesController } from './files.controller';

@Module({ imports: [FileStorageModule, UsulanModule], controllers: [FilesController] })
export class FilesModule {}
