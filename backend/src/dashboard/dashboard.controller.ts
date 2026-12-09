import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../common/decorators';
import type { Role } from '../common/domain';
import type { User } from '../generated/prisma/client';
import {
  DashboardService,
  type PegawaiDashboard,
  type SatkerDashboard,
  type TimJfDashboard,
} from './dashboard.service';

/** Tim JF, Super Admin and Pimpinan share one dashboard (stage 3). */
const TIM_JF_DASHBOARD: Role[] = ['tim_jf', 'super_admin', 'pimpinan'];

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** `type` tells the shape. `jf` filters the dashboards of every role but pegawai. */
  @Get()
  show(
    @CurrentUser() user: User,
    @Query('jf') jf?: unknown,
  ): Promise<PegawaiDashboard | SatkerDashboard | TimJfDashboard> {
    if (TIM_JF_DASHBOARD.includes(user.role as Role)) return this.dashboard.timJf({ jf });
    return user.role === 'admin_satker'
      ? this.dashboard.adminSatker(user, { jf })
      : this.dashboard.pegawai(user);
  }
}
