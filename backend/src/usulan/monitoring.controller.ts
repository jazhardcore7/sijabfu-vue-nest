import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Roles } from '../common/decorators';
import { BERKAS_MAX_MB, STATUS_LABELS, statusLabel, type StatusKey } from '../common/domain';
import { UploadThrottlerGuard } from '../common/upload-throttler.guard';
import { FileStorage } from '../files/file-storage.service';
import {
  PdfUploadInterceptor,
  UploadedPdfs,
  type PdfUpload,
  type PdfUploads,
} from '../files/pdf-upload.interceptor';
import type { User, Usulan } from '../generated/prisma/client';
import { RollbackDto, SelesaikanDto, TetapkanDto } from './dto/monitoring.dto';
import {
  UsulanListService,
  type ListQuery,
  type UsulanList,
  type UsulanListItem,
} from './usulan-list.service';
import { rollbackTargets, UsulanStateMachine } from './usulan-state-machine';
import { PROGRESS, stagesAt, type TrackerDetail } from './usulan-tracker.service';

interface MonitoringItem extends UsulanListItem {
  progress: number;
  stages: Pick<TrackerDetail['stages'][number], 'key' | 'label' | 'state'>[];
  /** Empty when this user may not roll back (FR-MON-5). */
  rollbackTo: { value: StatusKey; label: string }[];
}

interface MonitoringView extends UsulanList {
  data: MonitoringItem[];
  counts: Record<StatusKey | 'total', number>;
}

/** Monitoring Progress UKOM (PRD 5.6). Status changes only through the state machine (FR-MON-2). */
@Roles('tim_jf', 'super_admin')
@Controller('monitoring')
export class MonitoringController {
  constructor(
    private readonly usulanList: UsulanListService,
    private readonly stateMachine: UsulanStateMachine,
    private readonly storage: FileStorage,
  ) {}

  /** Pimpinan reads the list only; every action below stays with Tim JF and Super Admin. */
  @Roles('tim_jf', 'super_admin', 'pimpinan')
  @Get()
  async index(@CurrentUser() user: User, @Query() query: ListQuery): Promise<MonitoringView> {
    const list = await this.usulanList.list(query);
    return {
      ...list,
      data: list.data.map((item) => ({
        ...item,
        progress: PROGRESS[item.statusKey],
        stages: stagesAt(item.statusKey).map(({ key, state }) => ({
          key,
          // Short names: "Disetujui", not "Disetujui (MS)"
          label: STATUS_LABELS[key].replace(' (MS)', ''),
          state,
        })),
        rollbackTo:
          user.role === 'super_admin'
            ? rollbackTargets(item.statusKey).map((key) => ({
                value: key,
                label: STATUS_LABELS[key],
              }))
            : [],
      })),
      counts: await this.usulanList.counts(query),
    };
  }

  /** FR-MON-4 */
  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(new PdfUploadInterceptor(['surat'], BERKAS_MAX_MB, 'surat usulan'))
  @Post(':id/tetapkan')
  @HttpCode(200)
  async issueSurat(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: TetapkanDto,
    @UploadedPdfs() { surat }: PdfUploads,
  ): Promise<{ message: string }> {
    const usulan = await this.usulanList.findSubmitted(id);
    await this.withDocument(usulan, 'disetujui', surat, usulan.suratUsulanPath, (path) =>
      this.stateMachine.issueSurat(usulan, user, path, dto.catatan),
    );
    return {
      message: `${usulan.namaLengkap}: Surat usulan diterbitkan. Status: Ditetapkan.`,
    };
  }

  /** FR-MON-4 */
  @UseGuards(UploadThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(new PdfUploadInterceptor(['sertifikat'], BERKAS_MAX_MB, 'sertifikat UKOM'))
  @Post(':id/selesaikan')
  @HttpCode(200)
  async complete(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: SelesaikanDto,
    @UploadedPdfs() { sertifikat }: PdfUploads,
  ): Promise<{ message: string }> {
    const usulan = await this.usulanList.findSubmitted(id);
    await this.withDocument(usulan, 'ditetapkan', sertifikat, usulan.sertifikatPath, (path) =>
      this.stateMachine.complete(usulan, user, path, dto.hasilUkom, dto.catatan),
    );
    return { message: `${usulan.namaLengkap}: Sertifikat UKOM diunggah. Status: Selesai.` };
  }

  /** FR-MON-5. The state machine refuses everyone but a Super Admin. */
  @Post(':id/rollback')
  @HttpCode(200)
  async rollback(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: RollbackDto,
  ): Promise<{ message: string }> {
    const usulan = await this.usulanList.findSubmitted(id);
    const { statusKey } = await this.stateMachine.rollback(
      usulan,
      user,
      dto.keStatus ?? '',
      dto.alasan ?? null,
    );
    return {
      message: `${usulan.namaLengkap}: Status dikembalikan ke ${statusLabel(statusKey)}.`,
    };
  }

  /**
   * Stores the document for a transition. Without a path the state machine refuses with the right
   * reason, so nothing is written when the document or the status is wrong.
   */
  private async withDocument(
    usulan: Usulan,
    from: StatusKey,
    upload: PdfUpload | undefined,
    replaced: string | null,
    transition: (path: string | null) => Promise<Usulan>,
  ): Promise<void> {
    const paths =
      upload && usulan.statusKey === from
        ? await this.storage.save('usulan', [upload.content])
        : [];
    try {
      await transition(paths[0] ?? null);
    } catch (error) {
      await this.storage.remove(paths);
      throw error;
    }
    // Left by a rollback
    if (replaced) await this.storage.remove([replaced]);
  }
}
