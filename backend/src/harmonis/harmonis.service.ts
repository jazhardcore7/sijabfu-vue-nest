import { Injectable, Logger } from '@nestjs/common';
import type { AngkaKredit, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertFakeDriver } from '../sso/fake-driver';
import { SsoDriverError } from '../sso/sso-provider';
import { FakeHarmonisClient } from './fake-harmonis.client';
import type { HarmonisAngkaKredit, HarmonisClient } from './harmonis-client';

export interface HarmonisSyncResult {
  ok: boolean;
  /** When not ok, a warning: the stored angka kredit stays. */
  message: string;
  angkaKredit: AngkaKredit | null;
}

const FALLBACK = 'Angka kredit yang tersimpan tetap dipakai.';

@Injectable()
export class HarmonisService {
  private readonly logger = new Logger(HarmonisService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Resolved per call, so a wrong driver gives a warning instead of stopping the API. */
  client(): HarmonisClient {
    assertFakeDriver(process.env.HARMONIS_DRIVER, 'Harmonis');
    return new FakeHarmonisClient();
  }

  /** Stores the angka kredit of Harmonis for this user, with the time of the sync. */
  async syncUser(user: User): Promise<HarmonisSyncResult> {
    const stored = () => this.prisma.angkaKredit.findUnique({ where: { userId: user.id } });
    let data: HarmonisAngkaKredit | null;
    try {
      data = await this.client().angkaKreditByNip(user.nip);
    } catch (error) {
      this.logger.warn(`Harmonis sync failed: ${String(error)}`);
      const reason = error instanceof SsoDriverError ? error.message : 'Sinkron Harmonis gagal.';
      return { ok: false, message: `${reason} ${FALLBACK}`, angkaKredit: await stored() };
    }
    if (!data) {
      return {
        ok: false,
        message: `Data angka kredit NIP Anda tidak ditemukan di Harmonis. ${FALLBACK}`,
        angkaKredit: await stored(),
      };
    }

    const values = { nilai: data.nilai, syncedAt: new Date() };
    const angkaKredit = await this.prisma.angkaKredit.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...values },
      update: values,
    });
    return { ok: true, message: 'Angka kredit berhasil disinkronkan dari Harmonis.', angkaKredit };
  }
}
