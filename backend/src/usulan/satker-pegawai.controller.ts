import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../common/decorators';
import { PROVINSI, SATKER_LABELS, type SatkerTipe } from '../common/domain';
import { pageMeta, type PageMeta } from '../common/pagination';
import type { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SimpegService } from '../simpeg/simpeg.service';
import { SatkerService, type SatkerFormView } from './satker.service';
import { USULAN_AKTIF, UsulanFormService } from './usulan-form.service';
import { searchText, type ListQuery } from './usulan-list.service';
import { UsulanPolicy } from './usulan.policy';

interface PegawaiList {
  data: {
    id: number;
    name: string;
    nip: string;
    jabatan: string | null;
    unitKerja: string | null;
    satkerLabel: string;
    satkerKode: string | null;
    /** Has an active proposal, so cannot be picked. */
    hasActive: boolean;
  }[];
  meta: PageMeta;
  /** Province of the Admin; null when it is not filled in. */
  provinsi: string | null;
}

interface PegawaiSyncResult {
  ok: boolean;
  message: string;
  unitKerja: string | null;
  /** The sync moved the pegawai out of scope: back to the picker (FR-SATKER-10). */
  outOfScope: boolean;
}

/** Pegawai an Admin Satker may propose (FR-SATKER-8, FR-SATKER-10). */
@Roles('admin_satker')
@Controller('satker/pegawai')
export class SatkerPegawaiController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: UsulanPolicy,
    private readonly satker: SatkerService,
    private readonly form: UsulanFormService,
    private readonly simpeg: SimpegService,
  ) {}

  @Get()
  async index(@CurrentUser() admin: User, @Query() query: ListQuery): Promise<PegawaiList> {
    const where: Prisma.UserWhereInput = this.policy.inScopeOf(admin);
    const q = searchText(query);
    if (q) where.OR = [{ name: { contains: q } }, { nip: { contains: q } }];

    const meta = pageMeta(query.page, await this.prisma.user.count({ where }));
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return {
      data: await Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          name: row.name,
          nip: row.nip,
          jabatan: row.jabatan,
          unitKerja: row.unitKerja,
          satkerLabel: SATKER_LABELS[row.satkerTipe as SatkerTipe],
          satkerKode: row.satkerKode,
          hasActive: (await this.policy.activeFor(row.id)) !== null,
        })),
      ),
      meta,
      provinsi: admin.provinsiKode && (PROVINSI[admin.provinsiKode] ?? admin.provinsiKode),
    };
  }

  /** Empty form for a new proposal. */
  @Get(':id')
  async show(@CurrentUser() admin: User, @Param('id') id: string): Promise<SatkerFormView> {
    const pegawai = await this.satker.pegawaiInScope(id, admin);
    if (await this.policy.activeFor(pegawai.id)) {
      throw new UnprocessableEntityException(USULAN_AKTIF);
    }
    return {
      ...(await this.form.view(null, pegawai, admin)),
      id: null,
      pegawaiId: pegawai.id,
    };
  }

  /** A failed sync is a warning, not an error: the form keeps working. */
  @Post(':id/sinkron')
  @HttpCode(200)
  async sync(@CurrentUser() admin: User, @Param('id') id: string): Promise<PegawaiSyncResult> {
    const pegawai = await this.satker.pegawaiInScope(id, admin);
    const failed = `Sinkron SIMPEG/SIASN untuk ${pegawai.name} gagal atau data tidak ditemukan.`;
    const { ok, message, user } = await this.simpeg.syncUser(pegawai, {
      failed,
      notFound: failed,
      fallback: 'Data akun pegawai tetap dapat dipakai.',
    });
    const { unitKerja } = user;
    if (!ok) return { ok, message, unitKerja, outOfScope: false };

    const inScope = await this.prisma.user.count({
      where: { id: user.id, AND: this.policy.inScopeOf(admin) },
    });
    return {
      ok,
      message: inScope
        ? `Data ${user.name} berhasil disinkronkan dengan SIMPEG/SIASN.`
        : `Menurut SIMPEG/SIASN, ${user.name} kini di luar cakupan satuan kerja Anda.`,
      unitKerja,
      outOfScope: inScope === 0,
    };
  }
}
