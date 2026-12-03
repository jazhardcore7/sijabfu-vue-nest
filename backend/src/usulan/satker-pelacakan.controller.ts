import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import type { User, Usulan } from '../generated/prisma/client';
import { OwnUsulan, OwnUsulanGuard } from './own-usulan.guard';
import { notFound, SatkerService, type TrackedUsulanList } from './satker.service';
import type { ListQuery } from './usulan-list.service';
import { UsulanTrackerService, type TrackerDetail } from './usulan-tracker.service';

/** Pelacakan Status of the Admin Satker: submitted proposals of their own (FR-SATKER-14). */
@Roles('admin_satker')
@Controller('satker/pelacakan')
export class SatkerPelacakanController {
  constructor(
    private readonly satker: SatkerService,
    private readonly tracker: UsulanTrackerService,
  ) {}

  @Get()
  index(@CurrentUser() admin: User, @Query() query: ListQuery): Promise<TrackedUsulanList> {
    return this.satker.tracked(query, admin);
  }

  @UseGuards(OwnUsulanGuard)
  @Get(':id')
  show(@OwnUsulan() usulan: Usulan): Promise<TrackerDetail> {
    if (usulan.statusKey === null) throw notFound();
    return this.tracker.detail(usulan.id);
  }
}
