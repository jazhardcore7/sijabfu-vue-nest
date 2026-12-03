import { Injectable, NotFoundException } from '@nestjs/common';
import { KATEGORI_REGULASI } from '../common/domain';
import { fieldError } from '../common/errors';
import { pageMeta, type PageMeta } from '../common/pagination';
import { FileStorage } from '../files/file-storage.service';
import type { PdfUpload } from '../files/pdf-upload.interceptor';
import type { Prisma, Regulasi, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { RegulasiDto } from './regulasi.dto';

export interface RegulasiItem {
  id: number;
  judul: string;
  kategori: string;
  nomor: string;
  tahun: number;
  hasFile: boolean;
}

export interface RegulasiGroup {
  kategori: string;
  items: RegulasiItem[];
}

/** The only reader and writer of regulations. Soft-deleted rows do not exist for it. */
@Injectable()
export class RegulasiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
  ) {}

  /** FR-REG-1: always every category, newest year first. */
  async grouped(q: unknown): Promise<RegulasiGroup[]> {
    const rows = await this.prisma.regulasi.findMany({
      where: matching(q),
      orderBy: [{ tahun: 'desc' }, { nomor: 'asc' }, { id: 'asc' }],
    });
    return KATEGORI_REGULASI.map((kategori) => ({
      kategori,
      items: rows.filter((row) => row.kategori === kategori).map(toItem),
    }));
  }

  /** FR-REG-2 */
  async page(q: unknown, page: unknown): Promise<{ data: RegulasiItem[]; meta: PageMeta }> {
    const where = matching(q);
    const meta = pageMeta(page, await this.prisma.regulasi.count({ where }));
    const rows = await this.prisma.regulasi.findMany({
      where,
      orderBy: [{ kategori: 'asc' }, { tahun: 'desc' }, { nomor: 'asc' }, { id: 'asc' }],
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return { data: rows.map(toItem), meta };
  }

  async file(id: string): Promise<{ stored: { path: string; size: number }; name: string }> {
    const regulasi = await this.prisma.regulasi.findFirst({ where: existing(id) });
    if (!regulasi) throw notFound();
    const stored = await this.storage.find(regulasi.filePath);
    if (!stored) throw new NotFoundException('File belum tersedia.');
    return { stored, name: downloadName(regulasi) };
  }

  async create(dto: RegulasiDto, upload: PdfUpload | undefined, user: User): Promise<void> {
    if (!upload) throw fieldError('file', 'File PDF regulasi wajib diunggah.');
    await this.withFile(upload, (filePath) =>
      this.prisma.regulasi.create({ data: { ...dto, filePath, uploadedById: user.id } }),
    );
  }

  /** Without an upload the file stays. */
  async update(
    id: string,
    dto: RegulasiDto,
    upload: PdfUpload | undefined,
    user: User,
  ): Promise<void> {
    const replaced = await this.withFile(upload, (filePath) =>
      // One transaction, so two replacements at once cannot both see the same old file
      this.prisma.$transaction(async (tx) => {
        const old = await tx.regulasi.findFirst({ where: existing(id) });
        if (!old) throw notFound();
        await tx.regulasi.update({
          where: { id: old.id },
          data: { ...dto, ...(filePath ? { filePath, uploadedById: user.id } : {}) },
        });
        return filePath ? old.filePath : null;
      }),
    );
    if (replaced) await this.storage.remove([replaced]);
  }

  /** Soft delete: the file stays on disk, so the regulation can be restored. */
  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.regulasi.updateMany({
      where: existing(id),
      data: { deletedAt: new Date() },
    });
    if (count === 0) throw notFound();
  }

  /** Stores the upload first and removes it again when saving fails (PRD 9). */
  private async withFile<T>(
    upload: PdfUpload | undefined,
    save: (filePath: string | null) => Promise<T>,
  ): Promise<T> {
    const paths = upload ? await this.storage.save('regulasi', [upload.content]) : [];
    try {
      return await save(paths[0] ?? null);
    } catch (error) {
      await this.storage.remove(paths);
      throw error;
    }
  }
}

/** Part of the title or the number. */
function matching(q: unknown): Prisma.RegulasiWhereInput {
  const text = typeof q === 'string' ? q.trim() : '';
  return {
    deletedAt: null,
    ...(text ? { OR: [{ judul: { contains: text } }, { nomor: { contains: text } }] } : {}),
  };
}

/** Ids start at 1, so 0 finds nothing. */
function existing(id: string): Prisma.RegulasiWhereInput {
  return { id: /^\d{1,9}$/.test(id) ? Number(id) : 0, deletedAt: null };
}

function notFound(): NotFoundException {
  return new NotFoundException('Halaman tidak ditemukan.');
}

function toItem({ id, judul, kategori, nomor, tahun, filePath }: Regulasi): RegulasiItem {
  return { id, judul, kategori, nomor, tahun, hasFile: filePath !== null };
}

/** "Perka BPS No. 4 Tahun 2020" gives Perka-BPS-No-4-Tahun-2020.pdf (PRD 5.7). */
function downloadName({ id, nomor }: Regulasi): string {
  const slug = nomor.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || `regulasi-${id}`}.pdf`;
}
