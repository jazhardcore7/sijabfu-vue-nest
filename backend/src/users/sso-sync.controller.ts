import { Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import type { User } from '../generated/prisma/client';
import { SsoSyncService, type SsoSyncHistory } from './sso-sync.service';

/** Sinkronisasi Data SSO (FR-USR-2). */
@Roles('super_admin')
@Controller('admin/sso-sync')
export class SsoSyncController {
  constructor(private readonly sync: SsoSyncService) {}

  @Get()
  index(@Query('page') page?: unknown): Promise<SsoSyncHistory> {
    return this.sync.history(page);
  }

  /** `ok` is false when nothing could be read; failed rows alone are part of a finished run. */
  @HttpCode(200)
  @Post()
  async run(@CurrentUser() user: User): Promise<{ ok: boolean; message: string }> {
    const log = await this.sync.run(user);
    if (log.error && log.createdCount + log.updatedCount + log.failedCount === 0) {
      return { ok: false, message: `Sinkronisasi gagal: ${log.error}` };
    }
    return {
      ok: true,
      message: `Sinkronisasi selesai: ${log.createdCount} user baru, ${log.updatedCount} diperbarui, ${log.failedCount} gagal, ${log.satkerMissingCount} user tanpa data satker.`,
    };
  }
}
