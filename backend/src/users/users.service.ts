import { randomBytes } from 'node:crypto';
import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { hash } from 'argon2';
import { PROVINSI, ROLE_LABELS, SATKER_LABELS, type Role, type SatkerTipe } from '../common/domain';
import { fieldError } from '../common/errors';
import { pageMeta, type PageMeta } from '../common/pagination';
import { resolveSatker } from '../common/satker';
import { Prisma, type User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  isKey,
  PROVINSI_OPTIONS,
  SATKER_OPTIONS,
  searchText,
  type FilterOption,
  type ListQuery,
} from '../usulan/usulan-list.service';
import type { CreateUserDto, UserDto } from './user.dto';

/** Filter value for users without satker data. */
const SATKER_KOSONG = 'kosong';

export interface UserItem {
  id: number;
  name: string;
  nip: string;
  email: string;
  role: Role;
  roleLabel: string;
  isActive: boolean;
  satkerTipe: SatkerTipe | null;
  satkerLabel: string | null;
  satkerKode: string | null;
  provinsiKode: string | null;
  provinsi: string | null;
}

export interface UserList {
  data: UserItem[];
  meta: PageMeta;
  filters: Record<'role' | 'satker' | 'provinsi', FilterOption[]>;
  /** Users without satker data, whatever the filters are: they cannot submit. */
  satkerMissing: number;
}

const FILTERS: UserList['filters'] = {
  role: Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })),
  satker: [...SATKER_OPTIONS, { value: SATKER_KOSONG, label: 'Satker belum diisi' }],
  provinsi: PROVINSI_OPTIONS,
};

type Satker = Pick<User, 'satkerTipe' | 'satkerKode' | 'provinsiKode'>;

/** Daftar User (FR-USR-1, FR-SATKER-3). */
@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListQuery): Promise<UserList> {
    const { role, satker, provinsi } = query;
    const q = searchText(query);
    const where: Prisma.UserWhereInput = {
      ...(isKey(ROLE_LABELS, role) ? { role } : {}),
      ...(satker === SATKER_KOSONG ? { satkerTipe: null } : {}),
      ...(isKey(SATKER_LABELS, satker) ? { satkerTipe: satker } : {}),
      ...(isKey(PROVINSI, provinsi) ? { provinsiKode: provinsi } : {}),
      ...(q
        ? { OR: [{ name: { contains: q } }, { nip: { contains: q } }, { email: { contains: q } }] }
        : {}),
    };
    const meta = pageMeta(query.page, await this.prisma.user.count({ where }));
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (meta.page - 1) * meta.perPage,
      take: meta.perPage,
    });
    return {
      data: rows.map(toItem),
      meta,
      filters: FILTERS,
      satkerMissing: await this.prisma.user.count({ where: { satkerTipe: null } }),
    };
  }

  /** Checks and change in one transaction, so two requests cannot remove the last Super Admin. */
  async update(id: string, dto: UserDto, actor: User): Promise<User> {
    return this.prisma.$transaction(async (tx) => {
      const user = /^\d{1,9}$/.test(id)
        ? await tx.user.findUnique({ where: { id: Number(id) } })
        : null;
      if (!user) throw new NotFoundException('Halaman tidak ditemukan.');

      const satker = newSatker(user, dto);
      refuse(satkerError(dto.role, satker));

      const isSuper = (role: string) => role === ('super_admin' satisfies Role);
      if (user.id === actor.id && isSuper(user.role) && (!isSuper(dto.role) || !dto.isActive)) {
        refuse('Anda tidak dapat menurunkan role atau menonaktifkan akun Anda sendiri.');
      }
      if (isSuper(user.role) && user.isActive && (!isSuper(dto.role) || !dto.isActive)) {
        const active = await tx.user.count({
          where: { role: 'super_admin' satisfies Role, isActive: true },
        });
        if (active <= 1) {
          refuse('Super Admin aktif terakhir tidak dapat diturunkan atau dinonaktifkan.');
        }
      }

      return tx.user.update({
        where: { id: user.id },
        data: { role: dto.role, isActive: dto.isActive, ...satker },
      });
    });
  }

  /**
   * Tambah User (FR-USR-2). The account signs in through SSO with its NIP; the password is random
   * and never shown, so it cannot be used.
   */
  async create(dto: CreateUserDto): Promise<User> {
    const resolved = resolveSatker(dto);
    const satker: Satker = {
      satkerTipe: resolved.satkerTipe ?? null,
      satkerKode: resolved.satkerKode ?? null,
      provinsiKode: resolved.provinsiKode ?? null,
    };
    const problem = newSatkerError(dto.role, satker);
    if (problem) throw fieldError('satkerTipe', problem);

    // Hashing is slow: not in the transaction
    const passwordHash = await hash(randomBytes(32).toString('base64url'));
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (await tx.user.findUnique({ where: { nip: dto.nip } })) {
          throw fieldError('nip', NIP_TERPAKAI);
        }
        if (await tx.user.findUnique({ where: { email: dto.email } })) {
          throw fieldError('email', EMAIL_TERPAKAI);
        }
        return tx.user.create({
          data: {
            nip: dto.nip,
            name: dto.name,
            email: dto.email,
            role: dto.role,
            isActive: true,
            jabatan: dto.jabatan || null,
            unitKerja: dto.unitKerja || null,
            passwordHash,
            ...satker,
          },
        });
      });
    } catch (error) {
      // Another request took the NIP or email between the check and the insert
      const target = uniqueTarget(error);
      if (target === 'nip') throw fieldError('nip', NIP_TERPAKAI);
      if (target === 'email') throw fieldError('email', EMAIL_TERPAKAI);
      throw error;
    }
  }
}

/** FR-SATKER-3, plus what a new account needs: a Daerah satker has its code. */
function newSatkerError(role: Role, satker: Satker): string | null {
  const { satkerTipe, satkerKode } = satker;
  const daerah = satkerTipe === 'provinsi' || satkerTipe === 'kabkota';
  if (daerah && !satkerKode) {
    return 'Kode satker wajib diisi untuk satuan kerja Provinsi atau Kabupaten/Kota.';
  }
  if (satkerTipe === 'pusat' && satkerKode && satkerKode !== '0000') {
    return 'Kode satker Pusat adalah 0000.';
  }
  if (daerah && satkerKode === '0000') {
    return 'Kode satker 0000 hanya untuk Pusat.';
  }
  return satkerError(role, satker);
}

function uniqueTarget(error: unknown): 'nip' | 'email' | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return null;
  }
  const text = JSON.stringify(error.meta ?? {});
  if (text.includes('nip')) return 'nip';
  if (text.includes('email')) return 'email';
  return null;
}

const NIP_TERPAKAI = 'NIP sudah terdaftar.';
const EMAIL_TERPAKAI = 'Email sudah dipakai user lain.';

function newSatker(user: User, dto: UserDto): Satker {
  const keep = <T>(value: T | undefined, stored: T): T => (value === undefined ? stored : value);
  const satkerTipe = keep<string | null>(dto.satkerTipe, user.satkerTipe);
  return {
    satkerTipe,
    satkerKode: keep(dto.satkerKode, user.satkerKode),
    provinsiKode: satkerTipe === 'pusat' ? null : keep(dto.provinsiKode, user.provinsiKode),
  };
}

/** FR-SATKER-3 */
function satkerError(role: Role, { satkerTipe, satkerKode, provinsiKode }: Satker): string | null {
  const daerah = satkerTipe === 'provinsi' || satkerTipe === 'kabkota';
  if (role === 'admin_satker' && !daerah) {
    return 'Admin Satuan Kerja Provinsi harus memiliki satuan kerja Provinsi atau Kabupaten/Kota.';
  }
  if (role === 'admin_satker' && !provinsiKode) {
    return 'Admin Satuan Kerja Provinsi wajib memiliki provinsi.';
  }
  if (daerah && !provinsiKode) {
    return 'Satuan kerja Provinsi atau Kabupaten/Kota wajib memiliki provinsi.';
  }
  if (satkerKode && provinsiKode && !satkerKode.startsWith(provinsiKode)) {
    return `Kode satker ${satkerKode} tidak berada di provinsi yang dipilih.`;
  }
  return null;
}

function refuse(message: string | null): void {
  if (message) throw new UnprocessableEntityException(message);
}

function toItem(user: User): UserItem {
  const { id, name, nip, email, isActive, satkerKode, provinsiKode } = user;
  return {
    id,
    name,
    nip,
    email,
    role: user.role as Role,
    roleLabel: ROLE_LABELS[user.role as Role],
    isActive,
    satkerTipe: user.satkerTipe as SatkerTipe | null,
    satkerLabel: user.satkerTipe && SATKER_LABELS[user.satkerTipe as SatkerTipe],
    satkerKode,
    provinsiKode,
    provinsi: provinsiKode && (PROVINSI[provinsiKode] ?? provinsiKode),
  };
}
