import { createReadStream } from 'node:fs';
import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators';
import type { User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsulanPolicy } from '../usulan/usulan.policy';
import { contentDisposition } from './content-disposition';
import { FileStorage } from './file-storage.service';

interface UsulanFile {
  usulan: Usulan;
  path: string | null;
  name: string;
}

/** The only way to a proposal's files (FR-PS-6). */
@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly storage: FileStorage,
  ) {}

  @Get(':type/:id')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, no-store')
  async show(
    @CurrentUser() user: User,
    @Param('type') type: string,
    @Param('id') id: string,
    @Query('mode') mode?: string,
  ): Promise<StreamableFile> {
    const file = /^\d{1,9}$/.test(id) ? await this.lookUp(type, Number(id)) : null;
    if (!file) throw new NotFoundException('Dokumen belum diunggah.');

    if (
      !this.policy.canView(user, file.usulan) ||
      (type === 'surat' && !this.policy.canOpenSurat(user, file.usulan)) ||
      (type === 'sertifikat' && !this.policy.canOpenSertifikat(user, file.usulan))
    ) {
      throw new ForbiddenException('Akses ditolak: Anda tidak dapat membuka dokumen ini.');
    }

    const stored = await this.storage.find(file.path);
    if (!stored) throw new NotFoundException('Dokumen belum diunggah.');
    return new StreamableFile(createReadStream(stored.path), {
      type: 'application/pdf',
      length: stored.size,
      disposition: contentDisposition(mode === 'preview' ? 'inline' : 'attachment', file.name),
    });
  }

  private async lookUp(type: string, id: number): Promise<UsulanFile | null> {
    if (type === 'berkas') {
      const berkas = await this.prisma.usulanBerkas.findUnique({
        where: { id },
        include: { usulan: true },
      });
      return berkas && { usulan: berkas.usulan, path: berkas.filePath, name: berkas.originalName };
    }

    if (type !== 'surat' && type !== 'sertifikat') return null;
    const usulan = await this.prisma.usulan.findUnique({ where: { id } });
    if (!usulan) return null;
    return type === 'surat'
      ? { usulan, path: usulan.suratUsulanPath, name: `surat-usulan-${usulan.nip}.pdf` }
      : { usulan, path: usulan.sertifikatPath, name: `sertifikat-ukom-${usulan.nip}.pdf` };
  }
}
