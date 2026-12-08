import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators';
import { isStaff } from '../common/domain';
import type { User } from '../generated/prisma/client';
import {
  DashboardService,
  type PegawaiDashboard,
  type SatkerDashboard,
  type StaffDashboard,
  type TimJfDashboard,
} from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** `type` tells the shape. `page` is for the proposal table of a Super Admin, `jf` for Tim JF and Admin Provinsi. */
  @Get()
  show(
    @CurrentUser() user: User,
    @Query('page') page?: unknown,
    @Query('jf') jf?: unknown,
  ): Promise<PegawaiDashboard | SatkerDashboard | StaffDashboard | TimJfDashboard> {
    if (user.role === 'tim_jf') return this.dashboard.timJf({ jf });
    if (isStaff(user.role)) return this.dashboard.staff(user, page);
    return user.role === 'admin_satker'
      ? this.dashboard.adminSatker(user, { jf })
      : this.dashboard.pegawai(user);
  }
}
