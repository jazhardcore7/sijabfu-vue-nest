import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators';
import { isStaff } from '../common/domain';
import type { User } from '../generated/prisma/client';
import {
  DashboardService,
  type PegawaiDashboard,
  type SatkerDashboard,
  type StaffDashboard,
} from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** `type` tells the shape. `page` is for the proposal table of staff. */
  @Get()
  show(
    @CurrentUser() user: User,
    @Query('page') page?: unknown,
  ): Promise<PegawaiDashboard | SatkerDashboard | StaffDashboard> {
    if (isStaff(user.role)) return this.dashboard.staff(user, page);
    return user.role === 'admin_satker'
      ? this.dashboard.adminSatker(user)
      : this.dashboard.pegawai(user);
  }
}
