import { Injectable, Logger } from '@nestjs/common';
import { resolveSatker } from '../common/satker';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertFakeDriver } from '../sso/fake-driver';
import { SsoDriverError } from '../sso/sso-provider';
import { FakeSimpegDirectory } from './fake-simpeg.directory';
import type { SimpegDirectory, SimpegPerson } from './simpeg-directory';

export interface SimpegSyncResult {
  ok: boolean;
  /** When not ok, a warning: the form keeps working with the stored data. */
  message: string;
  user: User;
}

export interface SimpegSyncTexts {
  failed: string;
  notFound: string;
  /** Ends every warning. */
  fallback: string;
}

const OWN_ACCOUNT: SimpegSyncTexts = {
  failed: 'Sinkron SIMPEG/SIASN gagal.',
  notFound: 'Data NIP Anda tidak ditemukan di SIMPEG/SIASN.',
  fallback: 'Data dari akun Anda tetap dapat dipakai.',
};

@Injectable()
export class SimpegService {
  private readonly logger = new Logger(SimpegService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Resolved per call, so a wrong driver gives a warning instead of stopping the API. */
  directory(): SimpegDirectory {
    assertFakeDriver(process.env.SIMPEG_DRIVER);
    return new FakeSimpegDirectory();
  }

  /** FR-PU-1: updates name, jabatan, unit kerja and satker. NIP and role never change. */
  async syncUser(user: User, texts = OWN_ACCOUNT): Promise<SimpegSyncResult> {
    let person: SimpegPerson | null;
    try {
      person = await this.directory().findByNip(user.nip);
    } catch (error) {
      this.logger.warn(`SIMPEG sync failed: ${String(error)}`);
      const reason = error instanceof SsoDriverError ? error.message : texts.failed;
      return { ok: false, message: `${reason} ${texts.fallback}`, user };
    }
    if (!person) {
      return { ok: false, message: `${texts.notFound} ${texts.fallback}`, user };
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      // Prisma leaves `undefined` fields as they are
      data: {
        name: person.name?.trim() || undefined,
        jabatan: person.jabatan?.trim() || undefined,
        unitKerja: person.unitKerja?.trim() || undefined,
        ...resolveSatker(person),
      },
    });
    return {
      ok: true,
      message: 'Data berhasil disinkronkan dengan SIMPEG/SIASN.',
      user: updated,
    };
  }
}
