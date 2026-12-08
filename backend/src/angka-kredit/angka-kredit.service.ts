import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  LAPORAN_AK_MAX_MB,
  LAPORAN_AK_STATUS_LABELS,
  type LaporanAkStatus,
} from '../common/domain';
import { fieldError } from '../common/errors';
import { FileStorage } from '../files/file-storage.service';
import { PdfUploadInterceptor, type PdfUploads } from '../files/pdf-upload.interceptor';
import { Prisma, type LaporanAngkaKredit, type User } from '../generated/prisma/client';
import { HarmonisService } from '../harmonis/harmonis.service';
import { PrismaService } from '../prisma/prisma.service';
import type { LaporanAngkaKreditDto } from './angka-kredit.dto';

export const buktiUpload = new PdfUploadInterceptor(['bukti'], LAPORAN_AK_MAX_MB, 'bukti laporan');

/** The year in Asia/Jakarta (UTC+7, no daylight saving). */
export function tahunBerjalan(now = new Date()): number {
  return new Date(now.getTime() + 7 * 3_600_000).getUTCFullYear();
}

export interface AngkaKreditNilai {
  nilai: number;
  syncedAt: Date;
}

export interface LaporanItem {
  tahun: number;
  angkaKredit: number;
  buktiName: string;
  catatan: string | null;
  status: LaporanAkStatus;
  statusLabel: string;
  submittedAt: Date;
  /** The note of Tim Pembinaan JF; required when the status is perbaikan. */
  reviewCatatan: string | null;
  reviewedAt: Date | null;
}

export interface AngkaKreditView {
  /** Null until the first sync from Harmonis. */
  angkaKredit: AngkaKreditNilai | null;
  tahun: number;
  /** The report of `tahun`, or null when it was not sent yet. */
  laporanTahunIni: LaporanItem | null;
  /** Every report, newest year first. */
  riwayat: LaporanItem[];
  maxMb: number;
}

/** Angka kredit and yearly reports of the signed-in pegawai only: no route takes a user id. */
@Injectable()
export class AngkaKreditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly harmonis: HarmonisService,
    private readonly storage: FileStorage,
  ) {}

  async view(user: User): Promise<AngkaKreditView> {
    const tahun = tahunBerjalan();
    const stored = await this.prisma.angkaKredit.findUnique({ where: { userId: user.id } });
    const rows = await this.prisma.laporanAngkaKredit.findMany({
      where: { userId: user.id },
      orderBy: { tahun: 'desc' },
    });
    const riwayat = rows.map(laporanItem);
    return {
      angkaKredit: stored && { nilai: stored.nilai, syncedAt: stored.syncedAt },
      tahun,
      laporanTahunIni: riwayat.find((item) => item.tahun === tahun) ?? null,
      riwayat,
      maxMb: LAPORAN_AK_MAX_MB,
    };
  }

  async sync(
    user: User,
  ): Promise<{ ok: boolean; message: string; angkaKredit: AngkaKreditNilai | null }> {
    const { ok, message, angkaKredit } = await this.harmonis.syncUser(user);
    return {
      ok,
      message,
      angkaKredit: angkaKredit && { nilai: angkaKredit.nilai, syncedAt: angkaKredit.syncedAt },
    };
  }

  /** The report of this year, with the angka kredit stored now. Sent once a year. */
  async kirim(user: User, dto: LaporanAngkaKreditDto, uploads: PdfUploads): Promise<LaporanItem> {
    const tahun = tahunBerjalan();
    const stored = await this.prisma.angkaKredit.findUnique({ where: { userId: user.id } });
    if (!stored) {
      throw new UnprocessableEntityException(
        'Angka kredit belum tersedia. Sinkronkan dari Harmonis terlebih dahulu.',
      );
    }
    if (await this.prisma.laporanAngkaKredit.findUnique({ where: unique(user, tahun) })) {
      throw sudahDikirim(tahun);
    }
    const bukti = uploads.bukti;
    if (!bukti) throw fieldError('bukti', 'Bukti laporan wajib diunggah.');

    const [path] = await this.storage.save('angka-kredit', [bukti.content]);
    try {
      const laporan = await this.prisma.laporanAngkaKredit.create({
        data: {
          userId: user.id,
          tahun,
          angkaKredit: stored.nilai,
          buktiPath: path,
          buktiName: bukti.originalName,
          buktiSize: bukti.content.length,
          catatan: dto.catatan || null,
          submittedAt: new Date(),
        },
      });
      return laporanItem(laporan);
    } catch (error) {
      await this.storage.remove([path]);
      // Sent at the same moment from another tab
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw sudahDikirim(tahun);
      }
      throw error;
    }
  }

  /**
   * Sends a report marked perbaikan again, with a new proof: it waits for the review again. The
   * angka kredit of this year is taken again from the stored value; that of an earlier year stays.
   */
  async kirimUlang(
    user: User,
    tahun: string,
    dto: LaporanAngkaKreditDto,
    uploads: PdfUploads,
  ): Promise<LaporanItem> {
    const laporan = /^\d{4}$/.test(tahun)
      ? await this.prisma.laporanAngkaKredit.findUnique({ where: unique(user, Number(tahun)) })
      : null;
    if (!laporan) throw new NotFoundException('Laporan tidak ditemukan.');
    if (laporan.status !== ('perbaikan' satisfies LaporanAkStatus))
      throw bukanPerbaikan(laporan.tahun);
    const bukti = uploads.bukti;
    if (!bukti) throw fieldError('bukti', 'Bukti laporan wajib diunggah.');

    const stored =
      laporan.tahun === tahunBerjalan()
        ? await this.prisma.angkaKredit.findUnique({ where: { userId: user.id } })
        : null;
    const [path] = await this.storage.save('angka-kredit', [bukti.content]);
    let count = 0;
    try {
      ({ count } = await this.prisma.laporanAngkaKredit.updateMany({
        where: { id: laporan.id, status: 'perbaikan' satisfies LaporanAkStatus },
        data: {
          angkaKredit: stored?.nilai ?? laporan.angkaKredit,
          buktiPath: path,
          buktiName: bukti.originalName,
          buktiSize: bukti.content.length,
          catatan: dto.catatan || null,
          status: 'terkirim' satisfies LaporanAkStatus,
          submittedAt: new Date(),
          reviewCatatan: null,
          reviewedById: null,
          reviewedAt: null,
        },
      }));
    } finally {
      if (count !== 1) await this.storage.remove([path]);
    }
    // Sent again at the same moment from another tab
    if (count !== 1) throw bukanPerbaikan(laporan.tahun);
    await this.storage.remove([laporan.buktiPath]);
    return laporanItem(
      await this.prisma.laporanAngkaKredit.findUniqueOrThrow({ where: { id: laporan.id } }),
    );
  }

  /** The proof of one of the user's own reports. */
  async bukti(user: User, tahun: string): Promise<{ path: string; size: number; name: string }> {
    const laporan = /^\d{4}$/.test(tahun)
      ? await this.prisma.laporanAngkaKredit.findUnique({ where: unique(user, Number(tahun)) })
      : null;
    const stored = await this.storage.find(laporan?.buktiPath ?? null);
    if (!laporan || !stored) throw new NotFoundException('Dokumen belum diunggah.');
    return { ...stored, name: laporan.buktiName };
  }
}

function unique(user: User, tahun: number) {
  return { userId_tahun: { userId: user.id, tahun } };
}

function sudahDikirim(tahun: number): UnprocessableEntityException {
  return new UnprocessableEntityException(`Laporan angka kredit tahun ${tahun} sudah dikirim.`);
}

function bukanPerbaikan(tahun: number): UnprocessableEntityException {
  return new UnprocessableEntityException(
    `Laporan angka kredit tahun ${tahun} hanya dapat dikirim ulang saat berstatus Perlu Perbaikan.`,
  );
}

function laporanItem(row: LaporanAngkaKredit): LaporanItem {
  const { tahun, angkaKredit, buktiName, catatan, submittedAt, reviewCatatan, reviewedAt } = row;
  const status = row.status as LaporanAkStatus;
  const statusLabel = LAPORAN_AK_STATUS_LABELS[status];
  return {
    tahun,
    angkaKredit,
    buktiName,
    catatan,
    status,
    statusLabel,
    submittedAt,
    reviewCatatan,
    reviewedAt,
  };
}
