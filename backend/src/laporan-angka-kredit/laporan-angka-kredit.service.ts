import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  LAPORAN_AK_STATUS_LABELS,
  PROVINSI,
  SATKER_LABELS,
  type LaporanAkStatus,
} from '../common/domain';
import { fieldError } from '../common/errors';
import { pageMeta, type PageMeta } from '../common/pagination';
import { FileStorage } from '../files/file-storage.service';
import type { LaporanAngkaKredit, Prisma, User } from '../generated/prisma/client';
import { NotificationDispatcher } from '../notifications/notification-dispatcher';
import { PrismaService } from '../prisma/prisma.service';
import { satkerOf } from '../tabulasi/tabulasi.service';
import {
  isKey,
  PROVINSI_OPTIONS,
  SATKER_OPTIONS,
  searchText,
  type FilterOption,
  type ListQuery,
} from '../usulan/usulan-list.service';
import type { ReviewLaporanDto } from './laporan-angka-kredit.dto';

const PEGAWAI_SELECT = {
  name: true,
  nip: true,
  jabatan: true,
  unitKerja: true,
  satkerTipe: true,
  satkerKode: true,
  provinsiKode: true,
} satisfies Prisma.UserSelect;

type Pegawai = Prisma.UserGetPayload<{ select: typeof PEGAWAI_SELECT }>;

export interface LaporanReviewItem {
  id: number;
  tahun: number;
  nama: string;
  nip: string;
  satker: string;
  angkaKredit: number;
  status: LaporanAkStatus;
  statusLabel: string;
  submittedAt: Date;
  reviewedAt: Date | null;
}

export interface LaporanReviewList {
  data: LaporanReviewItem[];
  meta: PageMeta;
  filters: Record<'tahun' | 'status' | 'satker' | 'provinsi', FilterOption[]>;
}

export interface LaporanReviewDetail extends LaporanReviewItem {
  jabatan: string | null;
  unitKerja: string | null;
  catatan: string | null;
  buktiName: string;
  buktiSize: number;
  reviewCatatan: string | null;
  reviewedBy: string | null;
  /** Only a report that waits for the review can be reviewed. */
  canReview: boolean;
}

const STATUS_OPTIONS: FilterOption[] = Object.entries(LAPORAN_AK_STATUS_LABELS).map(
  ([value, label]) => ({ value, label }),
);

/** Review of the yearly angka kredit reports by Tim Pembinaan JF and Super Admin. */
@Injectable()
export class LaporanAngkaKreditService {
  private readonly logger = new Logger(LaporanAngkaKreditService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: FileStorage,
    private readonly dispatcher: NotificationDispatcher,
  ) {}

  /** Filters: `tahun`, `status`, `satker`, `provinsi` and `q` (name or NIP). Unknown values are ignored. */
  async list(query: ListQuery): Promise<LaporanReviewList> {
    const { tahun, status, satker, provinsi } = query;
    const q = searchText(query);
    const where: Prisma.LaporanAngkaKreditWhereInput = {
      ...(typeof tahun === 'string' && /^\d{4}$/.test(tahun) ? { tahun: Number(tahun) } : {}),
      ...(isKey(LAPORAN_AK_STATUS_LABELS, status) ? { status } : {}),
      user: {
        ...(isKey(SATKER_LABELS, satker) ? { satkerTipe: satker } : {}),
        ...(isKey(PROVINSI, provinsi) ? { provinsiKode: provinsi } : {}),
        ...(q ? { OR: [{ nip: { contains: q } }, { name: { contains: q } }] } : {}),
      },
    };

    const meta = pageMeta(query.page, await this.prisma.laporanAngkaKredit.count({ where }));
    const rows = await this.prisma.laporanAngkaKredit.findMany({
      where,
      include: { user: { select: PEGAWAI_SELECT } },
      orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    const years = await this.prisma.laporanAngkaKredit.findMany({
      distinct: ['tahun'],
      select: { tahun: true },
      orderBy: { tahun: 'desc' },
    });
    return {
      data: rows.map((row) => item(row, row.user)),
      meta,
      filters: {
        tahun: years.map(({ tahun: value }) => ({ value: String(value), label: String(value) })),
        status: STATUS_OPTIONS,
        satker: SATKER_OPTIONS,
        provinsi: PROVINSI_OPTIONS,
      },
    };
  }

  async detail(id: string): Promise<LaporanReviewDetail> {
    const row = await this.prisma.laporanAngkaKredit.findUnique({
      where: { id: this.parseId(id) },
      include: { user: { select: PEGAWAI_SELECT }, reviewedBy: { select: { name: true } } },
    });
    if (!row) throw notFound();
    return {
      ...item(row, row.user),
      jabatan: row.user.jabatan,
      unitKerja: row.user.unitKerja,
      catatan: row.catatan,
      buktiName: row.buktiName,
      buktiSize: row.buktiSize,
      reviewCatatan: row.reviewCatatan,
      reviewedBy: row.reviewedBy?.name ?? null,
      canReview: row.status === ('terkirim' satisfies LaporanAkStatus),
    };
  }

  async bukti(id: string): Promise<{ path: string; size: number; name: string }> {
    const laporan = await this.prisma.laporanAngkaKredit.findUnique({
      where: { id: this.parseId(id) },
    });
    const stored = await this.storage.find(laporan?.buktiPath ?? null);
    if (!laporan || !stored) throw new NotFoundException('Dokumen belum diunggah.');
    return { ...stored, name: laporan.buktiName };
  }

  /** Diterima, or perbaikan with a note. Only once per sending: a second review gets 422. */
  async review(id: string, reviewer: User, dto: ReviewLaporanDto): Promise<LaporanAngkaKredit> {
    const laporanId = this.parseId(id);
    const catatan = dto.catatan?.trim() || null;
    if (dto.hasil === 'perbaikan' && catatan === null) {
      throw fieldError('catatan', 'Catatan wajib diisi untuk laporan yang perlu perbaikan.');
    }
    if (!(await this.prisma.laporanAngkaKredit.findUnique({ where: { id: laporanId } }))) {
      throw notFound();
    }

    const { count } = await this.prisma.laporanAngkaKredit.updateMany({
      where: { id: laporanId, status: 'terkirim' satisfies LaporanAkStatus },
      data: {
        status: dto.hasil,
        reviewCatatan: catatan,
        reviewedById: reviewer.id,
        reviewedAt: new Date(),
      },
    });
    if (count !== 1) {
      throw new UnprocessableEntityException(
        'Laporan ini sudah direview. Muat ulang halaman untuk melihat status terbaru.',
      );
    }
    const laporan = await this.prisma.laporanAngkaKredit.findUniqueOrThrow({
      where: { id: laporanId },
    });
    try {
      await this.dispatcher.laporanReview(laporan);
    } catch (error) {
      // The review is saved; the notification is not worth an error
      this.logger.error(
        `Notification for the review of laporan ${laporanId} failed`,
        error instanceof Error ? error.stack : error,
      );
    }
    return laporan;
  }

  private parseId(id: string): number {
    if (!/^\d{1,9}$/.test(id)) throw notFound();
    return Number(id);
  }
}

function notFound(): NotFoundException {
  return new NotFoundException('Halaman tidak ditemukan.');
}

function item(row: LaporanAngkaKredit, user: Pegawai): LaporanReviewItem {
  const status = row.status as LaporanAkStatus;
  return {
    id: row.id,
    tahun: row.tahun,
    nama: user.name,
    nip: user.nip,
    satker: satkerOf(user).label,
    angkaKredit: row.angkaKredit,
    status,
    statusLabel: LAPORAN_AK_STATUS_LABELS[status],
    submittedAt: row.submittedAt,
    reviewedAt: row.reviewedAt,
  };
}
