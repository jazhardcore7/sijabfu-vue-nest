import { Injectable } from '@nestjs/common';
import {
  BERKAS_PERSYARATAN,
  ROLE_LABELS,
  statusLabel,
  type Role,
  type StatusKey,
} from '../common/domain';
import type { User, Usulan } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isSertifikatUnlocked, isSuratUnlocked } from './usulan.policy';

/** The four stages (FR-PS-1). Perbaikan is part of the first one. */
const STAGES: { key: StatusKey; label: string; desc: string }[] = [
  {
    key: 'verifikasi',
    label: 'Verifikasi (Perbaikan)',
    desc: 'Tim Pembinaan JF memeriksa kelengkapan berkas usulan.',
  },
  {
    key: 'disetujui',
    label: 'Disetujui (MS/TMS)',
    desc: 'Berkas dinyatakan Memenuhi Syarat (MS).',
  },
  {
    key: 'ditetapkan',
    label: 'Ditetapkan',
    desc: 'Surat usulan diterbitkan dan dapat diunduh.',
  },
  { key: 'selesai', label: 'Selesai', desc: 'Sertifikat UKOM diunggah dan dapat diunduh.' },
];

export const PROGRESS: Record<StatusKey, number> = {
  verifikasi: 0,
  perbaikan: 0,
  disetujui: 25,
  ditetapkan: 50,
  selesai: 100,
};

export interface TrackerDetail {
  usulan: {
    id: number;
    statusKey: StatusKey;
    statusLabel: string;
    hasilVerifikasi: string | null;
    catatan: string | null;
    namaLengkap: string;
    nip: string;
    email: string;
    jabatanFungsional: string;
    jenisUsulan: string;
    satuanKerja: string;
    nomorSurat: string;
    halSurat: string;
    submittedAt: Date;
    diajukanOleh: string;
  };
  progress: number;
  stages: {
    key: StatusKey;
    label: string;
    desc: string;
    state: 'done' | 'active' | 'perbaikan' | 'pending';
  }[];
  flaggedBerkas: { label: string; catatan: string | null }[];
  /** Null until unlocked (FR-PS-4, FR-PS-5). Not uploaded: "Dokumen belum diunggah". */
  surat: { uploaded: boolean } | null;
  sertifikat: { uploaded: boolean; hasilUkom: string | null } | null;
  /** With the role of the actor, not the name, as in the Laravel app. */
  logs: {
    id: number;
    from: string | null;
    to: string;
    toStatus: string;
    actorRole: string;
    catatan: string | null;
    createdAt: Date;
  }[];
}

/** Tracker of one submitted proposal, for the pegawai and the Admin Satker. */
@Injectable()
export class UsulanTrackerService {
  constructor(private readonly prisma: PrismaService) {}

  async detail(id: number): Promise<TrackerDetail> {
    const usulan = await this.prisma.usulan.findUniqueOrThrow({
      where: { id },
      include: {
        submittedBy: true,
        statusLogs: { include: { actor: true }, orderBy: { id: 'asc' } },
        berkas: { where: { pemeriksaan: 'perlu_perbaikan' }, orderBy: { id: 'asc' } },
      },
    });

    const statusKey = usulan.statusKey as StatusKey;
    return {
      usulan: {
        id,
        statusKey,
        statusLabel: statusLabel(statusKey),
        hasilVerifikasi: usulan.hasilVerifikasi,
        catatan: usulan.catatan,
        namaLengkap: usulan.namaLengkap,
        nip: usulan.nip,
        email: usulan.email,
        jabatanFungsional: usulan.jabatanFungsional,
        jenisUsulan: usulan.jenisUsulan,
        satuanKerja: usulan.satuanKerja,
        nomorSurat: usulan.nomorSurat,
        halSurat: usulan.halSurat,
        submittedAt: usulan.submittedAt ?? usulan.createdAt,
        diajukanOleh: diajukanOleh(usulan),
      },
      progress: PROGRESS[statusKey],
      stages: stagesAt(statusKey),
      flaggedBerkas: usulan.berkas.map((file) => ({
        label: BERKAS_PERSYARATAN[file.jenisPersyaratan as keyof typeof BERKAS_PERSYARATAN],
        catatan: file.catatan,
      })),
      surat: isSuratUnlocked(usulan) ? { uploaded: usulan.suratUsulanPath !== null } : null,
      sertifikat: isSertifikatUnlocked(usulan)
        ? { uploaded: usulan.sertifikatPath !== null, hasilUkom: usulan.hasilUkom }
        : null,
      logs: usulan.statusLogs.map((log) => ({
        id: log.id,
        from: log.fromStatus && statusLabel(log.fromStatus),
        to: statusLabel(log.toStatus),
        toStatus: log.toStatus,
        actorRole: ROLE_LABELS[log.actor.role as Role],
        catatan: log.catatan,
        createdAt: log.createdAt,
      })),
    };
  }
}

/** "Mandiri", or the name and role label of the submitter (FR-SATKER-18). */
export function diajukanOleh(usulan: Usulan & { submittedBy: User }): string {
  const { submittedBy } = usulan;
  return submittedBy.id === usulan.userId
    ? 'Mandiri'
    : `${submittedBy.name} (${ROLE_LABELS[submittedBy.role as Role]})`;
}

export function stagesAt(statusKey: StatusKey): TrackerDetail['stages'] {
  const currentKey = statusKey === 'perbaikan' ? 'verifikasi' : statusKey;
  const current = STAGES.findIndex((stage) => stage.key === currentKey);
  return STAGES.map((stage, i) => {
    if (statusKey === 'selesai' || i < current) return { ...stage, state: 'done' };
    if (i > current) return { ...stage, state: 'pending' };
    return { ...stage, state: statusKey === 'perbaikan' ? 'perbaikan' : 'active' };
  });
}
