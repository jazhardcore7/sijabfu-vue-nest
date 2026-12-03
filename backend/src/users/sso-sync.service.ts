import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { hash } from 'argon2';
import { isEmail } from 'class-validator';
import type { Role } from '../common/domain';
import { limitText } from '../common/limit-text';
import { pageMeta, type PageMeta } from '../common/pagination';
import { resolveSatker } from '../common/satker';
import type { SsoSyncLog, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { SsoPerson } from '../sso/sso-provider';
import { SsoService } from '../sso/sso.service';

export interface SsoSyncHistory {
  data: (Omit<SsoSyncLog, 'triggeredById'> & { triggeredBy: string })[];
  meta: PageMeta;
  driver: string;
}

const ERROR_LENGTH = 2000;

/** A directory row that cannot be used. The message goes into the log of the run. */
class RowError extends Error {}

/**
 * Upserts users by NIP from the SSO directory (FR-USR-2). Roles never change, empty values never
 * clear stored ones (FR-SATKER-4), and each run writes one log.
 */
@Injectable()
export class SsoSyncService {
  private readonly logger = new Logger(SsoSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sso: SsoService,
  ) {}

  async history(page: unknown): Promise<SsoSyncHistory> {
    const meta = pageMeta(page, await this.prisma.ssoSyncLog.count());
    const rows = await this.prisma.ssoSyncLog.findMany({
      include: { triggeredBy: { select: { name: true } } },
      omit: { triggeredById: true },
      orderBy: { id: 'desc' },
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return {
      data: rows.map((log) => ({ ...log, triggeredBy: log.triggeredBy.name })),
      meta,
      driver: process.env.SSO_DRIVER || 'fake',
    };
  }

  async run(triggeredBy: User): Promise<SsoSyncLog> {
    const { id } = await this.prisma.ssoSyncLog.create({
      data: { triggeredById: triggeredBy.id, startedAt: new Date() },
    });
    const counts = { created: 0, updated: 0, unchanged: 0, failed: 0 };
    const errors: string[] = [];

    let people: readonly SsoPerson[] = [];
    try {
      people = await this.sso.provider().directory();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      errors.push(`Direktori SSO tidak dapat dibaca: ${reason}`);
    }
    for (const person of people) {
      try {
        counts[await this.upsert(person)] += 1;
      } catch (error) {
        counts.failed += 1;
        if (error instanceof RowError) {
          errors.push(error.message);
        } else {
          // Database texts are for the server log only
          this.logger.error(
            'SSO sync of one row failed',
            error instanceof Error ? error.stack : error,
          );
          errors.push(`Data NIP ${text(person.nip) || '(kosong)'} tidak dapat disimpan.`);
        }
      }
    }

    return this.prisma.ssoSyncLog.update({
      where: { id },
      data: {
        finishedAt: new Date(),
        createdCount: counts.created,
        updatedCount: counts.updated,
        failedCount: counts.failed,
        satkerMissingCount: await this.prisma.user.count({ where: { satkerTipe: null } }),
        // "..." is part of the limit
        error: errors.length > 0 ? limitText(errors.join(' | '), ERROR_LENGTH - 3) : null,
      },
    });
  }

  private async upsert(person: SsoPerson): Promise<'created' | 'updated' | 'unchanged'> {
    const { nip, name, email } = validRow(person);
    const isNew = (await this.prisma.user.count({ where: { nip } })) === 0;
    // Random and never shown, so it cannot be used. Hashing is slow: not in the transaction
    const passwordHash = isNew ? await hash(randomBytes(32).toString('base64url')) : null;

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { nip } });
      const emailOwner = await tx.user.findUnique({ where: { email } });
      if (emailOwner && emailOwner.nip !== nip) {
        throw new RowError(`Email ${email} untuk NIP ${nip} sudah dipakai user lain.`);
      }

      const ssoId = text(person.ssoId);
      const ssoIdFree = ssoId !== '' && (await tx.user.count({ where: { ssoId } })) === 0;
      const data = {
        name,
        email,
        ...(text(person.jabatan) ? { jabatan: text(person.jabatan) } : {}),
        ...(text(person.unitKerja) ? { unitKerja: text(person.unitKerja) } : {}),
        ...resolveSatker(person),
        ...(ssoIdFree && !user?.ssoId ? { ssoId } : {}),
      };

      if (!user) {
        if (!passwordHash) throw new RowError(`NIP ${nip} dihapus selama sinkronisasi.`);
        await tx.user.create({
          data: { ...data, nip, passwordHash, role: 'pegawai' satisfies Role, isActive: true },
        });
        return 'created';
      }
      const changed = Object.entries(data).some(
        ([key, value]) => user[key as keyof User] !== value,
      );
      if (!changed) return 'unchanged';
      await tx.user.update({ where: { id: user.id }, data });
      return 'updated';
    });
  }
}

function text(value: string | null | undefined): string {
  return String(value ?? '').trim();
}

function validRow(person: SsoPerson): { nip: string; name: string; email: string } {
  const nip = text(person.nip);
  const name = text(person.name);
  const email = text(person.email);
  const problems = [
    nip === '' ? 'NIP wajib diisi.' : nip.length > 25 ? 'NIP maksimal 25 karakter.' : null,
    name === '' ? 'Nama wajib diisi.' : name.length > 255 ? 'Nama maksimal 255 karakter.' : null,
    !isEmail(email) || email.length > 255 ? 'Email tidak valid.' : null,
  ].filter((problem) => problem !== null);
  if (problems.length > 0) {
    throw new RowError(`Data NIP ${nip || '(kosong)'} tidak valid: ${problems.join(', ')}`);
  }
  return { nip, name, email };
}
