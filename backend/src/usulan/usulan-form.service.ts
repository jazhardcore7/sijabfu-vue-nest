import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import {
  BERKAS_MAX_MB,
  BERKAS_PERSYARATAN,
  JABATAN_FUNGSIONAL,
  JENIS_USULAN,
  statusLabel,
  type StatusKey,
} from '../common/domain';
import { FileStorage } from '../files/file-storage.service';
import { PdfUploadInterceptor, type PdfUploads } from '../files/pdf-upload.interceptor';
import type { User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UsulanFormDto } from './dto/usulan-form.dto';
import { UsulanStateMachine } from './usulan-state-machine';
import { BELUM_SELESAI, isEditable, UsulanPolicy } from './usulan.policy';

/** FR-PU-6, FR-SATKER-9: many proposals at once, but not two open ones for the same JF and jenis. */
export const USULAN_SAMA =
  'Pegawai ini sudah memiliki usulan aktif untuk jabatan fungsional dan jenis usulan yang sama.';

/** One upload slot per required document: `berkas[skp]` (FR-PU-3). */
export const berkasUpload = new PdfUploadInterceptor(
  Object.keys(BERKAS_PERSYARATAN).map((key) => `berkas.${key}`),
  BERKAS_MAX_MB,
);

interface BerkasSlot {
  key: string;
  label: string;
  file: {
    id: number;
    originalName: string;
    perluPerbaikan: boolean;
    catatan: string | null;
  } | null;
}

export interface UsulanFormView {
  usulan: {
    statusKey: StatusKey | null;
    statusLabel: string;
    catatan: string | null;
    namaLengkap: string;
    jabatanFungsional: string;
    jenisUsulan: string;
  } | null;
  /** Null when the proposal is read-only for this user. */
  form: Pick<
    Usulan,
    'nomorSurat' | 'halSurat' | 'satuanKerja' | 'jabatanFungsional' | 'jenisUsulan'
  > | null;
  identity: Pick<User, 'name' | 'nip' | 'email' | 'jabatan'>;
  /** Null when this user may not open the files. */
  berkas: BerkasSlot[] | null;
  jabatanFungsionalList: readonly string[];
  jenisUsulanList: readonly string[];
  maxMb: number;
}

/**
 * Data entry and files of a proposal. `pegawai` is the proposed user and `submitter` the one who
 * works on it: the same person, or an Admin Satker (FR-SATKER-8).
 */
@Injectable()
export class UsulanFormService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly storage: FileStorage,
    private readonly stateMachine: UsulanStateMachine,
  ) {}

  async view(usulan: Usulan | null, pegawai: User, viewer: User): Promise<UsulanFormView> {
    const editable = usulan === null || (isEditable(usulan) && usulan.submittedById === viewer.id);
    const readable = usulan === null || this.policy.canView(viewer, usulan);
    return {
      usulan: usulan && {
        statusKey: usulan.statusKey as StatusKey | null,
        statusLabel: statusLabel(usulan.statusKey),
        catatan: usulan.catatan,
        namaLengkap: usulan.namaLengkap,
        jabatanFungsional: usulan.jabatanFungsional,
        jenisUsulan: usulan.jenisUsulan,
      },
      form: editable
        ? {
            nomorSurat: usulan?.nomorSurat ?? '',
            halSurat: usulan?.halSurat ?? '',
            satuanKerja: usulan?.satuanKerja ?? pegawai.unitKerja ?? '',
            jabatanFungsional: usulan?.jabatanFungsional ?? '',
            jenisUsulan: usulan?.jenisUsulan ?? '',
          }
        : null,
      identity: {
        name: pegawai.name,
        nip: pegawai.nip,
        email: pegawai.email,
        jabatan: pegawai.jabatan,
      },
      berkas: readable ? await this.slots(usulan) : null,
      jabatanFungsionalList: JABATAN_FUNGSIONAL,
      jenisUsulanList: JENIS_USULAN,
      maxMb: BERKAS_MAX_MB,
    };
  }

  /**
   * Saves the data and files, then submits when `aksi` is `kirim` (FR-PU-4). The save stays when the
   * submission is refused, so the uploads of an incomplete proposal are not lost.
   */
  async store(
    usulan: Usulan | null,
    pegawai: User,
    submitter: User,
    dto: UsulanFormDto,
    uploads: PdfUploads,
  ): Promise<Usulan> {
    const saved = await this.save(usulan, pegawai, submitter, dto, uploads);
    if (dto.aksi !== 'kirim') return saved;
    if (saved.statusKey !== null) {
      throw new UnprocessableEntityException(
        'Gunakan tombol "Kirim ulang" untuk mengirim perbaikan.',
      );
    }
    return this.stateMachine.submit(saved, submitter);
  }

  private async save(
    usulan: Usulan | null,
    pegawai: User,
    submitter: User,
    dto: UsulanFormDto,
    uploads: PdfUploads,
  ): Promise<Usulan> {
    const data = {
      namaLengkap: pegawai.name,
      nip: pegawai.nip,
      email: pegawai.email,
      nomorSurat: dto.nomorSurat,
      halSurat: dto.halSurat,
      satuanKerja: dto.satuanKerja,
      jabatanFungsional: dto.jabatanFungsional,
      jenisUsulan: dto.jenisUsulan,
    };

    // Files are written before the transaction, because all other queries wait for it
    const entries = Object.entries(uploads);
    const contents = entries.map(([, upload]) => upload.content);
    const paths = await this.storage.save('usulan', contents);
    const files = entries.map(([field, upload], i) => ({
      jenisPersyaratan: field.replace('berkas.', ''),
      filePath: paths[i],
      originalName: [...upload.originalName].slice(0, 255).join(''),
      mime: upload.mime,
      size: upload.content.length,
    }));

    let result: { saved: Usulan; replaced: string[] };
    try {
      result = await this.prisma.$transaction(async (tx) => {
        // Checked again here: another request may have changed it since it was loaded
        if (usulan) {
          const current = await tx.usulan.findUnique({ where: { id: usulan.id } });
          if (!current || !isEditable(current)) throw notEditable(pegawai, submitter);
        }
        const sama = await tx.usulan.count({
          where: {
            userId: pegawai.id,
            jabatanFungsional: dto.jabatanFungsional,
            jenisUsulan: dto.jenisUsulan,
            ...BELUM_SELESAI,
            ...(usulan ? { id: { not: usulan.id } } : {}),
          },
        });
        if (sama > 0) throw new UnprocessableEntityException(USULAN_SAMA);

        const saved = usulan
          ? await tx.usulan.update({ where: { id: usulan.id }, data })
          : await tx.usulan.create({
              data: { ...data, userId: pegawai.id, submittedById: submitter.id },
            });

        const replaced = await tx.usulanBerkas.findMany({
          where: {
            usulanId: saved.id,
            jenisPersyaratan: { in: files.map((file) => file.jenisPersyaratan) },
          },
        });
        for (const { jenisPersyaratan, ...file } of files) {
          await tx.usulanBerkas.upsert({
            where: { usulanId_jenisPersyaratan: { usulanId: saved.id, jenisPersyaratan } },
            create: { ...file, usulanId: saved.id, jenisPersyaratan },
            // The review was about the old file (FR-PU-3)
            update: { ...file, pemeriksaan: null, catatan: null },
          });
        }
        return { saved, replaced: replaced.map((berkas) => berkas.filePath) };
      });
    } catch (error) {
      await this.storage.remove(paths);
      throw error;
    }

    await this.storage.remove(result.replaced);
    return result.saved;
  }

  private async slots(usulan: Usulan | null): Promise<BerkasSlot[]> {
    const files = usulan
      ? await this.prisma.usulanBerkas.findMany({ where: { usulanId: usulan.id } })
      : [];
    return Object.entries(BERKAS_PERSYARATAN).map(([key, label]) => {
      const file = files.find((berkas) => berkas.jenisPersyaratan === key);
      return {
        key,
        label,
        file: file
          ? {
              id: file.id,
              originalName: file.originalName,
              perluPerbaikan: file.pemeriksaan === 'perlu_perbaikan',
              catatan: file.catatan,
            }
          : null,
      };
    });
  }
}

export function notEditable(pegawai: User, submitter: User): UnprocessableEntityException {
  return new UnprocessableEntityException(
    pegawai.id === submitter.id
      ? 'Usulan Anda sedang diproses dan tidak dapat diubah.'
      : 'Usulan ini sedang diproses dan tidak dapat diubah.',
  );
}
