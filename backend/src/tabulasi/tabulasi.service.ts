import { Injectable } from '@nestjs/common';
import { JABATAN_FUNGSIONAL, PROVINSI, STATUS_LABELS, type StatusKey } from '../common/domain';
import type { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ListQuery } from '../usulan/usulan-list.service';

const WIB_OFFSET_MS = 7 * 3_600_000;
const STATUS_KEYS = Object.keys(STATUS_LABELS) as StatusKey[];

export type StatusCounts = Record<StatusKey, number>;

/** Submitted proposals of one satker, by the current satker of the proposed pegawai. */
export interface SatkerRekap {
  /** `pusat`, the satker code, or `tanpa` when the pegawai has no satker. */
  key: string;
  satker: string;
  counts: StatusCounts;
  total: number;
  persenSelesai: number;
}

export interface TabulasiGroup {
  /** `pusat`, the province code, or `tanpa`. */
  key: string;
  label: string;
  rows: SatkerRekap[];
}

export interface Tabulasi {
  jf: string | null;
  tahun: number | null;
  options: { jf: readonly string[]; tahun: number[] };
  statuses: { key: StatusKey; label: string }[];
  groups: TabulasiGroup[];
  total: Omit<SatkerRekap, 'key' | 'satker'>;
}

/** The filters both the Tim JF dashboard and Tabulasi understand. Unknown values are ignored. */
export function jfFilter({ jf }: ListQuery): string | null {
  return typeof jf === 'string' && JABATAN_FUNGSIONAL.includes(jf) ? jf : null;
}

export function tahunFilter({ tahun }: ListQuery): number | null {
  return typeof tahun === 'string' && /^\d{4}$/.test(tahun) ? Number(tahun) : null;
}

/** Submitted proposals, optionally of one JF and of one year of `submittedAt` in Asia/Jakarta. */
export function submittedWhere(jf: string | null, tahun: number | null = null) {
  return {
    statusKey: { not: null },
    ...(jf === null ? {} : { jabatanFungsional: jf }),
    ...(tahun === null
      ? {}
      : {
          submittedAt: {
            gte: new Date(Date.UTC(tahun, 0, 1) - WIB_OFFSET_MS),
            lt: new Date(Date.UTC(tahun + 1, 0, 1) - WIB_OFFSET_MS),
          },
        }),
  } satisfies Prisma.UsulanWhereInput;
}

type SatkerUser = Pick<User, 'satkerTipe' | 'satkerKode' | 'provinsiKode' | 'unitKerja'>;

/** Pusat is one satker; a Daerah satker is its code, named after the unit of its pegawai. */
export function satkerOf(user: SatkerUser): { key: string; label: string; group: string } {
  if (user.satkerTipe === 'pusat') return { key: 'pusat', label: 'BPS RI Pusat', group: 'pusat' };
  if (user.satkerKode && user.provinsiKode) {
    return {
      key: user.satkerKode,
      label: user.unitKerja ?? `Satker ${user.satkerKode}`,
      group: user.provinsiKode,
    };
  }
  return { key: 'tanpa', label: 'Satker belum diisi', group: 'tanpa' };
}

/** Rekap usulan per satker (Tabulasi, and Tracking Progress Usulan of the Tim JF dashboard). */
@Injectable()
export class TabulasiService {
  constructor(private readonly prisma: PrismaService) {}

  async tabulasi(query: ListQuery): Promise<Tabulasi> {
    const jf = jfFilter(query);
    const tahun = tahunFilter(query);
    const rows = await this.rekap(submittedWhere(jf, tahun));

    const groups = new Map<string, TabulasiGroup>();
    for (const { row, group } of rows) {
      const label =
        group === 'pusat'
          ? 'Pusat'
          : group === 'tanpa'
            ? 'Satker belum diisi'
            : `${group} ${PROVINSI[group] ?? ''}`.trim();
      if (!groups.has(group)) groups.set(group, { key: group, label, rows: [] });
      groups.get(group)!.rows.push(row);
    }
    // Pusat first, then the provinces by code, then pegawai without a satker
    const order = (key: string) => (key === 'pusat' ? '00' : key === 'tanpa' ? '99' : key);
    const sorted = [...groups.values()].sort((a, b) => compare(order(a.key), order(b.key)));
    for (const group of sorted) group.rows.sort((a, b) => compare(a.key, b.key));

    const counts = emptyCounts();
    for (const { row } of rows) for (const key of STATUS_KEYS) counts[key] += row.counts[key];
    return {
      jf,
      tahun,
      options: { jf: JABATAN_FUNGSIONAL, tahun: await this.years() },
      statuses: STATUS_KEYS.map((key) => ({ key, label: STATUS_LABELS[key] })),
      groups: sorted,
      total: totals(counts),
    };
  }

  /** One row per satker, in no particular order. */
  async rekap(where: Prisma.UsulanWhereInput): Promise<{ row: SatkerRekap; group: string }[]> {
    const usulan = await this.prisma.usulan.findMany({
      where,
      select: {
        statusKey: true,
        user: {
          select: { satkerTipe: true, satkerKode: true, provinsiKode: true, unitKerja: true },
        },
      },
    });
    const bySatker = new Map<string, { group: string; labels: string[]; counts: StatusCounts }>();
    for (const { statusKey, user } of usulan) {
      const { key, label, group } = satkerOf(user);
      if (!bySatker.has(key)) bySatker.set(key, { group, labels: [], counts: emptyCounts() });
      const entry = bySatker.get(key)!;
      entry.labels.push(label);
      entry.counts[statusKey as StatusKey] += 1;
    }
    return [...bySatker].map(([key, { group, labels, counts }]) => ({
      group,
      // The same name whatever order the database gives
      row: { key, satker: labels.sort()[0], ...totals(counts) },
    }));
  }

  /** Years with submitted proposals, newest first. */
  private async years(): Promise<number[]> {
    const rows = await this.prisma.usulan.findMany({
      where: { statusKey: { not: null }, submittedAt: { not: null } },
      select: { submittedAt: true },
    });
    const years = new Set(
      rows.map(({ submittedAt }) =>
        new Date(submittedAt!.getTime() + WIB_OFFSET_MS).getUTCFullYear(),
      ),
    );
    return [...years].sort((a, b) => b - a);
  }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function emptyCounts(): StatusCounts {
  return { verifikasi: 0, perbaikan: 0, disetujui: 0, ditetapkan: 0, selesai: 0 };
}

export function totals(counts: StatusCounts): Omit<SatkerRekap, 'key' | 'satker'> {
  const total = STATUS_KEYS.reduce((sum, key) => sum + counts[key], 0);
  return { counts, total, persenSelesai: persen(counts.selesai, total) };
}

export function persen(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 100);
}

const CSV_HEADER = [
  'Provinsi',
  'Satuan Kerja',
  ...STATUS_KEYS.map((key) => STATUS_LABELS[key]),
  'Total',
  'Persen Selesai',
];

/**
 * The table as CSV for Excel: UTF-8 with BOM, `;` between fields (the list separator of
 * Indonesian Excel), CRLF between rows.
 */
export function tabulasiCsv({ groups, total }: Tabulasi): string {
  const line = (cells: (string | number)[]) => cells.map(csvCell).join(';');
  const row = (provinsi: string, satker: string, r: Omit<SatkerRekap, 'key' | 'satker'>) =>
    line([
      provinsi,
      satker,
      ...STATUS_KEYS.map((key) => r.counts[key]),
      r.total,
      `${r.persenSelesai}%`,
    ]);
  const lines = [line(CSV_HEADER)];
  for (const group of groups) {
    for (const r of group.rows) lines.push(row(group.label, r.satker, r));
  }
  lines.push(row('Total', '', total));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function csvCell(value: string | number): string {
  let text = String(value);
  // A name that Excel would run as a formula
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
