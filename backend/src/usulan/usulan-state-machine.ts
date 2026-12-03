import {
  ForbiddenException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { BERKAS_PERSYARATAN, type Role, type StatusKey } from '../common/domain';
import type { Prisma, User, Usulan } from '../generated/prisma/client';
import { UsulanNotifier, type UsulanEvent } from '../notifications/usulan-notifier';
import { PrismaService } from '../prisma/prisma.service';

/** A rollback must go to a lower rank. */
const RANK: Record<StatusKey, number> = {
  verifikasi: 1,
  perbaikan: 1,
  disetujui: 2,
  ditetapkan: 3,
  selesai: 4,
};

/** Statuses a Super Admin may roll back to (FR-MON-5). */
export function rollbackTargets(from: StatusKey): StatusKey[] {
  return (Object.keys(RANK) as StatusKey[]).filter((to) => RANK[to] < RANK[from]);
}

interface Transition {
  event: UsulanEvent;
  from: StatusKey | null;
  to: StatusKey;
  /** Stored in the log. */
  catatan?: string | null;
  changes?: Prisma.UsulanUncheckedUpdateManyInput;
  /** Throws when a requirement is missing. Runs in the transaction, after the status check. */
  require?: (tx: Prisma.TransactionClient) => Promise<void> | void;
}

/**
 * The proposal lifecycle (PRD 4). Nothing else writes `statusKey`. A wrong actor gets 403, a
 * disallowed transition 422; both change nothing.
 */
@Injectable()
export class UsulanStateMachine {
  private readonly logger = new Logger(UsulanStateMachine.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: UsulanNotifier,
  ) {}

  submit(usulan: Usulan, actor: User): Promise<Usulan> {
    return this.send('submit', null, usulan, actor);
  }

  resubmit(usulan: Usulan, actor: User): Promise<Usulan> {
    return this.send('resubmit', 'perbaikan', usulan, actor);
  }

  /** `hasil`: `ms` or `tms`. TMS needs a catatan or a file marked `perlu_perbaikan` (FR-VB-4). */
  async decide(
    usulan: Usulan,
    actor: User,
    hasil: string,
    catatan?: string | null,
  ): Promise<Usulan> {
    this.assertStaff(actor);
    if (hasil !== 'ms' && hasil !== 'tms') {
      throw new UnprocessableEntityException('Hasil verifikasi harus "ms" atau "tms".');
    }

    const to = hasil === 'ms' ? 'disetujui' : 'perbaikan';
    const note = clean(catatan);
    return this.transition(usulan, actor, {
      event: 'decide',
      from: 'verifikasi',
      to,
      catatan: note,
      changes: {
        hasilVerifikasi: hasil,
        verifiedById: actor.id,
        verifiedAt: new Date(),
        ...(note === null ? {} : { catatan: note }),
      },
      require: async (tx) => {
        if (hasil === 'ms' || note !== null) return;
        const flagged = await tx.usulanBerkas.count({
          where: { usulanId: usulan.id, pemeriksaan: 'perlu_perbaikan' },
        });
        if (flagged === 0) {
          throw notAllowed(
            'verifikasi',
            to,
            'Keputusan TMS wajib disertai catatan atau berkas yang ditandai perlu perbaikan.',
          );
        }
      },
    });
  }

  async issueSurat(
    usulan: Usulan,
    actor: User,
    suratPath: string | null,
    catatan?: string | null,
  ): Promise<Usulan> {
    this.assertStaff(actor);
    const path = clean(suratPath);
    return this.transition(usulan, actor, {
      event: 'issueSurat',
      from: 'disetujui',
      to: 'ditetapkan',
      catatan: clean(catatan),
      changes: { suratUsulanPath: path },
      require: () => {
        if (path === null) {
          throw notAllowed('disetujui', 'ditetapkan', 'Surat usulan wajib diunggah.');
        }
      },
    });
  }

  async complete(
    usulan: Usulan,
    actor: User,
    sertifikatPath: string | null,
    hasilUkom?: string | null,
    catatan?: string | null,
  ): Promise<Usulan> {
    this.assertStaff(actor);
    const path = clean(sertifikatPath);
    return this.transition(usulan, actor, {
      event: 'complete',
      from: 'ditetapkan',
      to: 'selesai',
      catatan: clean(catatan),
      changes: { sertifikatPath: path, hasilUkom: clean(hasilUkom) },
      require: () => {
        if (path === null) {
          throw notAllowed('ditetapkan', 'selesai', 'Sertifikat UKOM wajib diunggah.');
        }
      },
    });
  }

  /** FR-MON-5. Only `statusKey` changes: results, notes and files stay stored. */
  async rollback(usulan: Usulan, actor: User, to: string, reason: string | null): Promise<Usulan> {
    if ((actor.role as Role) !== 'super_admin') {
      throw new ForbiddenException('Hanya Super Admin yang dapat melakukan rollback status.');
    }

    const from = usulan.statusKey;
    const note = clean(reason);
    if (note === null) throw notAllowed(from, to, 'Alasan rollback wajib diisi.');
    if (!isStatusKey(from) || !isStatusKey(to) || RANK[to] >= RANK[from]) {
      throw notAllowed(from, to, 'Rollback hanya boleh ke status sebelumnya.');
    }

    return this.transition(usulan, actor, {
      event: 'rollback',
      from,
      to,
      catatan: note,
      require: async (tx) => {
        if (from !== 'selesai') return;
        // One active proposal per pegawai (FR-PU-6): reopening this one would make two
        const latest = await tx.usulan.findFirst({
          where: { userId: usulan.userId },
          orderBy: { id: 'desc' },
        });
        if (latest && latest.id !== usulan.id && latest.statusKey !== 'selesai') {
          throw notAllowed(from, to, 'Pegawai ini sudah memiliki usulan aktif.');
        }
      },
    });
  }

  private async send(
    event: 'submit' | 'resubmit',
    from: StatusKey | null,
    usulan: Usulan,
    actor: User,
  ): Promise<Usulan> {
    this.assertSubmitter(usulan, actor);
    return this.transition(usulan, actor, {
      event,
      from,
      to: 'verifikasi',
      changes: { submittedAt: new Date() },
      require: async (tx) => {
        const berkas = await tx.usulanBerkas.findMany({ where: { usulanId: usulan.id } });
        const uploaded = new Set(berkas.map((b) => b.jenisPersyaratan));
        const missing = Object.entries(BERKAS_PERSYARATAN)
          .filter(([key]) => !uploaded.has(key))
          .map(([, label]) => label);
        if (missing.length > 0) {
          throw new UnprocessableEntityException(
            `Usulan belum dapat dikirim. Berkas yang belum diunggah: ${missing.join(', ')}.`,
          );
        }
      },
    });
  }

  private async transition(usulan: Usulan, actor: User, t: Transition): Promise<Usulan> {
    const catatan = t.catatan ?? null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.usulan.findUniqueOrThrow({ where: { id: usulan.id } });
      if (current.statusKey !== t.from) throw notAllowed(current.statusKey, t.to);
      await t.require?.(tx);

      const { count } = await tx.usulan.updateMany({
        where: { id: usulan.id, statusKey: t.from },
        data: { ...t.changes, statusKey: t.to },
      });
      if (count !== 1) throw notAllowed(t.from, t.to);

      await tx.usulanStatusLog.create({
        data: {
          usulanId: usulan.id,
          actorId: actor.id,
          fromStatus: t.from,
          toStatus: t.to,
          catatan,
        },
      });
      return tx.usulan.findUniqueOrThrow({ where: { id: usulan.id } });
    });

    try {
      await this.notifier.usulanTransition(t.event, updated, catatan);
    } catch (error) {
      // The change is saved. Failing here would make the caller delete files that are now in use
      this.logger.error(
        `Notification for ${t.event} of usulan ${usulan.id} failed`,
        error instanceof Error ? error.stack : error,
      );
    }
    return updated;
  }

  private assertStaff(actor: User): void {
    const role = actor.role as Role;
    if (role !== 'tim_jf' && role !== 'super_admin') {
      throw new ForbiddenException(
        'Hanya Tim Pembinaan JF atau Super Admin yang dapat mengubah status ini.',
      );
    }
  }

  /** The submitter: the pegawai who owns the proposal, or an Admin Satker (FR-SATKER-11). */
  private assertSubmitter(usulan: Usulan, actor: User): void {
    const role = actor.role as Role;
    const roleAllowed =
      role === 'admin_satker' || (role === 'pegawai' && usulan.userId === actor.id);
    if (usulan.submittedById !== actor.id || !roleAllowed) {
      throw new ForbiddenException('Hanya pengaju usulan yang dapat melakukan tindakan ini.');
    }
  }
}

function notAllowed(from: string | null, to: string, reason = ''): UnprocessableEntityException {
  return new UnprocessableEntityException(
    `Perubahan status dari "${from ?? 'baru'}" ke "${to}" tidak diizinkan. ${reason}`.trim(),
  );
}

function isStatusKey(value: string | null): value is StatusKey {
  return value !== null && Object.hasOwn(RANK, value);
}

function clean(value: string | null | undefined): string | null {
  return value?.trim() || null;
}
