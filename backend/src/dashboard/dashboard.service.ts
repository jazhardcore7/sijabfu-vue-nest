import { Injectable } from '@nestjs/common';
import {
  JENIS_USULAN,
  PROVINSI,
  ROLE_LABELS,
  SATKER_LABELS,
  STATUS_LABELS,
  statusLabel,
  type Role,
  type SatkerTipe,
  type StatusKey,
} from '../common/domain';
import type { Prisma, SsoSyncLog, User } from '../generated/prisma/client';
import {
  NotificationsService,
  type NotificationItem,
} from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsulanListService, type UsulanList } from '../usulan/usulan-list.service';
import { PROGRESS, stagesAt, type TrackerDetail } from '../usulan/usulan-tracker.service';

/** One bar of a chart. `key` is there when the bar has a fixed colour or meaning. */
export interface ChartBar {
  key?: string;
  label: string;
  value: number;
}

export interface PegawaiDashboard {
  type: 'pegawai';
  /** The latest submitted proposal, as on Pelacakan Status. */
  usulan:
    | (Pick<TrackerDetail, 'progress' | 'stages'> &
        Pick<
          TrackerDetail['usulan'],
          'statusKey' | 'statusLabel' | 'hasilVerifikasi' | 'jenisUsulan' | 'catatan'
        >)
    | null;
  notifications: NotificationItem[];
}

export interface SatkerDashboard {
  type: 'admin_satker';
  satkerLabel: string;
  /** Null when the Admin has no province. */
  provinsi: string | null;
  total: number;
  draf: number;
  perStatus: ChartBar[];
  dalamProses: {
    id: number;
    namaLengkap: string;
    nip: string;
    jenisUsulan: string;
    statusKey: StatusKey | null;
    statusLabel: string;
  }[];
  notifications: NotificationItem[];
}

export interface StaffDashboard {
  type: 'staf';
  charts: { status: ChartBar[]; jenis: ChartBar[]; bulan: ChartBar[] };
  usulan: Pick<UsulanList, 'data' | 'meta'>;
  /** Super Admin only (FR-DASH-5). */
  superAdmin: {
    /** The last run, or null when there was none. */
    ssoSync: Pick<
      SsoSyncLog,
      'startedAt' | 'finishedAt' | 'createdCount' | 'updatedCount' | 'failedCount' | 'error'
    > | null;
    usersPerRole: ChartBar[];
  } | null;
}

const LATEST_NOTIFICATIONS = 5;
const IN_PROCESS = 10;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const WIB_OFFSET_MS = 7 * 3_600_000;

/** Drafts are not counted, except as `draf` of the Admin Satker who made them. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly usulanList: UsulanListService,
  ) {}

  /** FR-DASH-3 */
  async pegawai(user: User): Promise<PegawaiDashboard> {
    const usulan = await this.prisma.usulan.findFirst({
      where: { userId: user.id, statusKey: { not: null } },
      orderBy: { id: 'desc' },
    });
    const statusKey = usulan?.statusKey as StatusKey;
    return {
      type: 'pegawai',
      usulan: usulan && {
        statusKey,
        statusLabel: statusLabel(statusKey),
        hasilVerifikasi: usulan.hasilVerifikasi,
        jenisUsulan: usulan.jenisUsulan,
        catatan: usulan.catatan,
        progress: PROGRESS[statusKey],
        stages: stagesAt(statusKey),
      },
      notifications: await this.notifications.latest(user, LATEST_NOTIFICATIONS),
    };
  }

  /** FR-SATKER-5, FR-SATKER-15: only what this Admin submitted. */
  async adminSatker(admin: User): Promise<SatkerDashboard> {
    const own = { submittedById: admin.id };
    const perStatus = await this.perStatus(own);
    const dalamProses = await this.prisma.usulan.findMany({
      where: {
        ...own,
        OR: [{ statusKey: null }, { statusKey: { not: 'selesai' satisfies StatusKey } }],
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: IN_PROCESS,
    });
    return {
      type: 'admin_satker',
      satkerLabel: SATKER_LABELS[admin.satkerTipe as SatkerTipe] ?? 'Belum diisi',
      provinsi: admin.provinsiKode && (PROVINSI[admin.provinsiKode] ?? admin.provinsiKode),
      total: perStatus.reduce((sum, { value }) => sum + value, 0),
      draf: await this.prisma.usulan.count({ where: { ...own, statusKey: null } }),
      perStatus,
      dalamProses: dalamProses.map((row) => ({
        id: row.id,
        namaLengkap: row.namaLengkap,
        nip: row.nip,
        jenisUsulan: row.jenisUsulan,
        statusKey: row.statusKey as StatusKey | null,
        statusLabel: statusLabel(row.statusKey),
      })),
      notifications: await this.notifications.latest(admin, LATEST_NOTIFICATIONS),
    };
  }

  /** FR-DASH-4, and FR-DASH-5 for a Super Admin. */
  async staff(user: User, page: unknown): Promise<StaffDashboard> {
    const { data, meta } = await this.usulanList.list({ page });
    return {
      type: 'staf',
      charts: {
        status: await this.perStatus({}),
        jenis: await this.perJenis(),
        bulan: await this.perBulan(),
      },
      usulan: { data, meta },
      superAdmin:
        user.role === 'super_admin'
          ? {
              ssoSync: await this.prisma.ssoSyncLog.findFirst({
                orderBy: { id: 'desc' },
                select: {
                  startedAt: true,
                  finishedAt: true,
                  createdCount: true,
                  updatedCount: true,
                  failedCount: true,
                  error: true,
                },
              }),
              usersPerRole: await this.usersPerRole(),
            }
          : null,
    };
  }

  private async perStatus(where: Prisma.UsulanWhereInput): Promise<ChartBar[]> {
    const groups = await this.prisma.usulan.groupBy({
      by: ['statusKey'],
      where: { ...where, statusKey: { not: null } },
      _count: true,
    });
    return bars(STATUS_LABELS, new Map(groups.map((g) => [g.statusKey, g._count])));
  }

  private async perJenis(): Promise<ChartBar[]> {
    const groups = await this.prisma.usulan.groupBy({
      by: ['jenisUsulan'],
      where: { statusKey: { not: null } },
      _count: true,
    });
    const counts = new Map(groups.map((g) => [g.jenisUsulan, g._count]));
    return JENIS_USULAN.map((label) => ({ label, value: counts.get(label) ?? 0 }));
  }

  /** The last 12 months in Asia/Jakarta, this one included, by `submittedAt`. */
  private async perBulan(): Promise<ChartBar[]> {
    const now = new Date(Date.now() + WIB_OFFSET_MS);
    const months = Array.from(
      { length: 12 },
      (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i)),
    );
    const rows = await this.prisma.usulan.findMany({
      where: {
        statusKey: { not: null },
        submittedAt: { gte: new Date(months[0].getTime() - WIB_OFFSET_MS) },
      },
      select: { submittedAt: true },
    });
    const counts = new Map<string, number>();
    for (const { submittedAt } of rows) {
      const month = new Date(submittedAt!.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
    }
    return months.map((month) => ({
      label: `${MONTHS[month.getUTCMonth()]} ${month.getUTCFullYear()}`,
      value: counts.get(month.toISOString().slice(0, 7)) ?? 0,
    }));
  }

  private async usersPerRole(): Promise<ChartBar[]> {
    const groups = await this.prisma.user.groupBy({ by: ['role'], _count: true });
    return bars(
      ROLE_LABELS satisfies Record<Role, string>,
      new Map(groups.map((g) => [g.role, g._count])),
    );
  }
}

/** One bar per label, in the order of the labels. */
function bars(labels: Record<string, string>, counts: Map<string | null, number>): ChartBar[] {
  return Object.entries(labels).map(([key, label]) => ({
    key,
    label,
    value: counts.get(key) ?? 0,
  }));
}
