import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, Matches, MaxLength } from 'class-validator';
import { PROVINSI, ROLE_LABELS, SATKER_LABELS, type Role, type SatkerTipe } from '../common/domain';
import { OptionalText, RequiredText } from '../common/text.decorators';

const emptyToNull = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value,
);

/** FR-USR-1, FR-SATKER-3. A missing satker field keeps the stored value, an empty one clears it. */
export class UserDto {
  @IsIn(Object.keys(ROLE_LABELS), { message: 'Role tidak dikenal.' })
  role!: Role;

  @IsBoolean({ message: 'Status akun tidak valid.' })
  isActive!: boolean;

  @emptyToNull
  @IsOptional()
  @IsIn(Object.keys(SATKER_LABELS), { message: 'Tipe satuan kerja tidak dikenal.' })
  satkerTipe?: SatkerTipe | null;

  @emptyToNull
  @IsOptional()
  @Matches(/^\d{4}$/, { message: 'Kode satker harus 4 digit angka.' })
  satkerKode?: string | null;

  @emptyToNull
  @IsOptional()
  @IsIn(Object.keys(PROVINSI), { message: 'Provinsi tidak dikenal.' })
  provinsiKode?: string | null;
}

const trim = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value,
);

/**
 * Tambah User (FR-USR-2). The only way to register a user: SSO login never creates one. Satker
 * fields are read like SSO and SIMPEG data (resolveSatker), then checked as in UserDto.
 */
export class CreateUserDto {
  @trim
  @Matches(/^\d{18}$/, { message: 'NIP harus 18 digit angka.' })
  nip!: string;

  @RequiredText('Nama', 255)
  name!: string;

  @trim
  @IsEmail({}, { message: 'Email tidak valid.' })
  @MaxLength(255, { message: 'Email maksimal 255 karakter.' })
  email!: string;

  @IsIn(Object.keys(ROLE_LABELS), { message: 'Role wajib dipilih.' })
  role!: Role;

  @OptionalText('Jabatan', 255)
  jabatan?: string | null;

  @OptionalText('Unit kerja', 255)
  unitKerja?: string | null;

  @emptyToNull
  @IsOptional()
  @IsIn(Object.keys(SATKER_LABELS), { message: 'Tipe satuan kerja tidak dikenal.' })
  satkerTipe?: SatkerTipe | null;

  @emptyToNull
  @IsOptional()
  @Matches(/^\d{4}$/, { message: 'Kode satker harus 4 digit angka.' })
  satkerKode?: string | null;

  @emptyToNull
  @IsOptional()
  @IsIn(Object.keys(PROVINSI), { message: 'Provinsi tidak dikenal.' })
  provinsiKode?: string | null;
}
