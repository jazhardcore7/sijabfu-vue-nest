import { Injectable } from '@nestjs/common';
import {
  JABATAN_FUNGSIONAL,
  JENIS_USULAN,
  PROVINSI,
  ROLE_LABELS,
  STATUS_LABELS,
  statusLabel,
  type Role,
  type StatusKey,
} from '../common/domain';
import { tahunBerjalan } from '../angka-kredit/angka-kredit.service';
import type { AngkaKredit, Prisma, SsoSyncLog, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  jfFilter,
  persen,
  satkerOf,
  submittedWhere,
  TabulasiService,
} from '../tabulasi/tabulasi.service';
import { UsulanListService, type ListQuery, type UsulanList } from '../usulan/usulan-list.service';
import { UsulanPolicy } from '../usulan/usulan.policy';
import { PROGRESS, stagesAt, type TrackerDetail } from '../usulan/usulan-tracker.service';

/** One bar of a chart. `key` is there when the bar has a fixed colour or meaning. */
export interface ChartBar {
  key?: string;
  label: string;
  value: number;
}

export interface PegawaiDashboard {
  type: 'pegawai';
  identitas: Pick<User, 'jabatan' | 'unitKerja'>;
  /** The latest submitted proposal, as on Pelacakan Status. */
  usulan:
    | (Pick<TrackerDetail, 'progress' | 'stages'> &
        Pick<
          TrackerDetail['usulan'],
          'statusKey' | 'statusLabel' | 'hasilVerifikasi' | 'jenisUsulan' | 'catatan'
        > & {
          /** False when an Admin Satker submitted it. */
          diajukanSendiri: boolean;
        })
    | null;
  /** The latest status changes of the pegawai's proposals, newest first. */
  aktivitas: { id: number; judul: string; catatan: string | null; createdAt: Date }[];
  /** Null until the first sync from Harmonis. */
  angkaKredit: Pick<AngkaKredit, 'nilai' | 'syncedAt'> | null;
  /** The yearly report of this year (Pelaporan Angka Kredit). */
  laporan: { tahun: number; terkirim: boolean };
}

/** Status of a pegawai on the Admin Provinsi dashboard: the latest proposal, or none. */
export type PegawaiWilayahStatus = StatusKey | 'draf' | 'belum';

/**
 * Admin Provinsi: the whole province, by the current satker of the pegawai, whoever submitted.
 * Read-only: editing stays limited to own submissions (FR-SATKER-11, 12).
 */
export interface SatkerDashboard {
  type: 'admin_satker';
  /** Null when the Admin has no province: every card is then empty. */
  provinsi: { kode: string; nama: string } | null;
  unitKerja: string | null;
  jf: string | null;
  jfOptions: readonly string[];
  ringkasan: TimJfDashboard['ringkasan'];
  /** Waiting for Tim JF: proposals in verifikasi and yearly reports not reviewed yet. */
  antrean: {
    total: number;
    items: {
      jenis: 'usulan' | 'angka_kredit';
      id: number;
      nama: string;
      satker: string;
      label: string;
      sejak: Date;
      hari: number;
      /** A proposal opens in Pelacakan only when this Admin submitted it. */
      bisaDibuka: boolean;
    }[];
  };
  /** Every satker of the province with proposals, most first. */
  tracking: TimJfDashboard['tracking'];
  /** Pegawai in scope (FR-SATKER-8), by name. */
  pegawai: {
    total: number;
    items: {
      id: number;
      nama: string;
      jabatan: string | null;
      status: { key: PegawaiWilayahStatus; label: string };
      /** No report of angka kredit this year. */
      belumLaporAk: boolean;
      /** No active proposal: "Ajukan Usulan" (FR-PU-6). */
      bisaDiajukan: boolean;
    }[];
  };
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

/** The Tim JF dashboard. Every card but `pengguna` follows the JF filter. */
export interface TimJfDashboard {
  type: 'tim_jf';
  /** Null for every JF. */
  jf: string | null;
  jfOptions: readonly string[];
  ringkasan: { total: number; selesai: number; persenSelesai: number; perStatus: ChartBar[] };
  /** The satkers with the most proposals, by the current satker of the proposed pegawai. */
  tracking: { satker: string; selesai: number; total: number; persen: number }[];
  /** Verifikasi and perbaikan, waiting longest first. */
  perluPerhatian: {
    total: number;
    items: {
      id: number;
      namaLengkap: string;
      satker: string;
      statusKey: StatusKey;
      statusLabel: string;
      /** When the proposal entered this status. */
      sejak: Date;
      hari: number;
    }[];
  };
  /** Proposals sent per month, the last 12 months in Asia/Jakarta. */
  tren: ChartBar[];
  /** Active accounts per role. */
  pengguna: ChartBar[];
}

/** Role names of the Tim JF dashboard; ROLE_LABELS stays for other places. */
const PENGGUNA_LABELS: Record<Role, string> = {
  pegawai: 'Pegawai',
  admin_satker: 'Admin Provinsi',
  tim_jf: 'Admin JF',
  super_admin: 'Super Admin',
};

const TRACKING = 5;
const PERLU_PERHATIAN = 4;
const DAY_MS = 86_400_000;
const LATEST_ACTIVITY = 5;
const ANTREAN = 5;
const PEGAWAI_WILAYAH = 5;
const PEGAWAI_STATUS: Record<PegawaiWilayahStatus, string> = {
  belum: 'Belum mengusulkan',
  draf: 'Draf',
  verifikasi: 'Proses Verifikasi',
  perbaikan: 'Perbaikan',
  disetujui: 'Siap UKOM',
  ditetapkan: 'Siap UKOM',
  selesai: 'Selesai',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const WIB_OFFSET_MS = 7 * 3_600_000;

/** Drafts are not counted, except as `draf` of the Admin Satker who made them. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usulanList: UsulanListService,
    private readonly tabulasi: TabulasiService,
    private readonly policy: UsulanPolicy,
  ) {}

  /** FR-DASH-3 */
  async pegawai(user: User): Promise<PegawaiDashboard> {
    const usulan = await this.prisma.usulan.findFirst({
      where: { userId: user.id, statusKey: { not: null } },
      orderBy: { id: 'desc' },
    });
    const statusKey = usulan?.statusKey as StatusKey;
    const logs = await this.prisma.usulanStatusLog.findMany({
      where: { usulan: { userId: user.id } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: LATEST_ACTIVITY,
    });
    const tahun = tahunBerjalan();
    const angkaKredit = await this.prisma.angkaKredit.findUnique({
      where: { userId: user.id },
      select: { nilai: true, syncedAt: true },
    });
    const laporan = await this.prisma.laporanAngkaKredit.count({
      where: { userId: user.id, tahun },
    });
    return {
      type: 'pegawai',
      identitas: { jabatan: user.jabatan, unitKerja: user.unitKerja },
      usulan: usulan && {
        statusKey,
        statusLabel: statusLabel(statusKey),
        hasilVerifikasi: usulan.hasilVerifikasi,
        jenisUsulan: usulan.jenisUsulan,
        catatan: usulan.catatan,
        progress: PROGRESS[statusKey],
        stages: stagesAt(statusKey),
        diajukanSendiri: usulan.submittedById === user.id,
      },
      aktivitas: logs.map((log) => ({
        id: log.id,
        judul: aktivitasJudul(log.fromStatus, log.toStatus, log.actorId !== user.id),
        catatan: log.catatan,
        createdAt: log.createdAt,
      })),
      angkaKredit,
      laporan: { tahun, terkirim: laporan > 0 },
    };
  }

  /** FR-SATKER-5, FR-SATKER-15 (stage 2B): the province of the Admin, filtered by `jf`. */
  async adminSatker(admin: User, query: ListQuery, now = new Date()): Promise<SatkerDashboard> {
    const jf = jfFilter(query);
    const kode = admin.provinsiKode || null;
    // Pegawai Daerah of this province; nothing when the Admin has none
    const wilayah: Prisma.UserWhereInput = {
      satkerTipe: { in: ['provinsi', 'kabkota'] },
      provinsiKode: { equals: kode, not: null },
    };
    const where: Prisma.UsulanWhereInput = { ...submittedWhere(jf), user: wilayah };
    const jabatan: Prisma.UserWhereInput = jf === null ? {} : { jabatan: { startsWith: jf } };

    const perStatus = await this.perStatus(where);
    const total = perStatus.reduce((sum, { value }) => sum + value, 0);
    const selesai = perStatus.find((bar) => bar.key === 'selesai')!.value;

    const hari = (sejak: Date) =>
      Math.max(0, Math.floor((now.getTime() - sejak.getTime()) / DAY_MS));
    const satkerSelect = {
      select: { satkerTipe: true, satkerKode: true, provinsiKode: true, unitKerja: true },
    } as const;
    const usulan = await this.prisma.usulan.findMany({
      where: { ...where, statusKey: 'verifikasi' satisfies StatusKey },
      include: {
        user: satkerSelect,
        statusLogs: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    });
    const laporan = await this.prisma.laporanAngkaKredit.findMany({
      where: { status: 'terkirim', user: { AND: [this.policy.inScopeOf(admin), jabatan] } },
      include: { user: { select: { name: true, ...satkerSelect.select } } },
    });
    const antrean = [
      ...usulan.map((row) => {
        const sejak = row.statusLogs[0]?.createdAt ?? row.submittedAt ?? row.createdAt;
        return {
          jenis: 'usulan' as const,
          id: row.id,
          nama: row.namaLengkap,
          satker: satkerOf(row.user).label,
          label: row.jenisUsulan.startsWith('Uji Kompetensi') ? 'Usulan UKOM' : row.jenisUsulan,
          sejak,
          hari: hari(sejak),
          bisaDibuka: row.submittedById === admin.id,
        };
      }),
      ...laporan.map((row) => ({
        jenis: 'angka_kredit' as const,
        id: row.id,
        nama: row.user.name,
        satker: satkerOf(row.user).label,
        label: 'Angka Kredit',
        sejak: row.submittedAt,
        hari: hari(row.submittedAt),
        bisaDibuka: true,
      })),
    ].sort((a, b) => a.sejak.getTime() - b.sejak.getTime() || a.id - b.id);

    const tracking = (await this.tabulasi.rekap(where))
      .map(({ row }) => row)
      .sort((a, b) => b.total - a.total || a.satker.localeCompare(b.satker))
      .map((row) => ({
        satker: row.satker,
        selesai: row.counts.selesai,
        total: row.total,
        persen: row.persenSelesai,
      }));

    const pegawaiWhere: Prisma.UserWhereInput = { AND: [this.policy.inScopeOf(admin), jabatan] };
    const pegawai = await this.prisma.user.findMany({
      where: pegawaiWhere,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: PEGAWAI_WILAYAH,
      include: {
        usulan: { orderBy: { id: 'desc' }, take: 1 },
        laporanAk: { where: { tahun: tahunBerjalan(now) }, select: { id: true } },
      },
    });

    return {
      type: 'admin_satker',
      provinsi: kode ? { kode, nama: PROVINSI[kode] ?? kode } : null,
      unitKerja: admin.unitKerja,
      jf,
      jfOptions: JABATAN_FUNGSIONAL,
      ringkasan: { total, selesai, persenSelesai: persen(selesai, total), perStatus },
      antrean: { total: antrean.length, items: antrean.slice(0, ANTREAN) },
      tracking,
      pegawai: {
        total: await this.prisma.user.count({ where: pegawaiWhere }),
        items: pegawai.map((row) => {
          const latest = row.usulan[0];
          const key: PegawaiWilayahStatus = !latest
            ? 'belum'
            : ((latest.statusKey as StatusKey | null) ?? 'draf');
          return {
            id: row.id,
            nama: row.name,
            jabatan: row.jabatan,
            status: { key, label: PEGAWAI_STATUS[key] },
            belumLaporAk: row.laporanAk.length === 0,
            bisaDiajukan: !latest || latest.statusKey === 'selesai',
          };
        }),
      },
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

  /** Tim Pembinaan JF. `jf`: one of JABATAN_FUNGSIONAL, otherwise every JF. */
  async timJf(query: ListQuery, now = new Date()): Promise<TimJfDashboard> {
    const jf = jfFilter(query);
    const where = submittedWhere(jf);

    const perStatus = await this.perStatus(where);
    const total = perStatus.reduce((sum, { value }) => sum + value, 0);
    const selesai = perStatus.find((bar) => bar.key === 'selesai')!.value;

    const tracking = (await this.tabulasi.rekap(where))
      .map(({ row }) => row)
      .sort((a, b) => b.total - a.total || a.satker.localeCompare(b.satker))
      .slice(0, TRACKING)
      .map((row) => ({
        satker: row.satker,
        selesai: row.counts.selesai,
        total: row.total,
        persen: row.persenSelesai,
      }));

    const tertunda = await this.prisma.usulan.findMany({
      where: { ...where, statusKey: { in: ['verifikasi', 'perbaikan'] satisfies StatusKey[] } },
      include: {
        user: {
          select: { satkerTipe: true, satkerKode: true, provinsiKode: true, unitKerja: true },
        },
        // Every status change is logged, so the latest log is the one into this status
        statusLogs: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    });
    const items = tertunda
      .map((row) => {
        const sejak = row.statusLogs[0]?.createdAt ?? row.submittedAt ?? row.createdAt;
        return {
          id: row.id,
          namaLengkap: row.namaLengkap,
          satker: satkerOf(row.user).label,
          statusKey: row.statusKey as StatusKey,
          statusLabel: statusLabel(row.statusKey),
          sejak,
          hari: Math.max(0, Math.floor((now.getTime() - sejak.getTime()) / DAY_MS)),
        };
      })
      .sort((a, b) => a.sejak.getTime() - b.sejak.getTime() || a.id - b.id);

    const roles = await this.prisma.user.groupBy({
      by: ['role'],
      where: { isActive: true },
      _count: true,
    });
    const perRole = new Map(roles.map((g) => [g.role, g._count]));

    return {
      type: 'tim_jf',
      jf,
      jfOptions: JABATAN_FUNGSIONAL,
      ringkasan: { total, selesai, persenSelesai: persen(selesai, total), perStatus },
      tracking,
      perluPerhatian: { total: items.length, items: items.slice(0, PERLU_PERHATIAN) },
      tren: await this.perBulan(where, now),
      pengguna: (Object.keys(PENGGUNA_LABELS) as Role[]).map((role) => ({
        key: role,
        label: PENGGUNA_LABELS[role],
        value: perRole.get(role) ?? 0,
      })),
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
  private async perBulan(
    where: Prisma.UsulanWhereInput = {},
    at = new Date(Date.now()),
  ): Promise<ChartBar[]> {
    const now = new Date(at.getTime() + WIB_OFFSET_MS);
    const months = Array.from(
      { length: 12 },
      (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i)),
    );
    const rows = await this.prisma.usulan.findMany({
      where: {
        ...where,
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

/** What a status change means for the pegawai (Aktivitas Terakhir). */
function aktivitasJudul(from: string | null, to: string, byAdmin: boolean): string {
  if (from === null) return byAdmin ? 'Usulan dikirim oleh Admin Satuan Kerja' : 'Usulan dikirim';
  if (from === 'perbaikan' && to === 'verifikasi') return 'Usulan dikirim ulang setelah perbaikan';
  if (from === 'verifikasi' && to === 'disetujui') return 'Berkas dinyatakan Memenuhi Syarat (MS)';
  if (from === 'verifikasi' && to === 'perbaikan') return 'Berkas perlu perbaikan (TMS)';
  if (from === 'disetujui' && to === 'ditetapkan') return 'Surat usulan diterbitkan';
  if (from === 'ditetapkan' && to === 'selesai') return 'Sertifikat UKOM diunggah';
  return `Status dikembalikan ke ${statusLabel(to)}`;
}

/** One bar per label, in the order of the labels. */
function bars(labels: Record<string, string>, counts: Map<string | null, number>): ChartBar[] {
  return Object.entries(labels).map(([key, label]) => ({
    key,
    label,
    value: counts.get(key) ?? 0,
  }));
}
