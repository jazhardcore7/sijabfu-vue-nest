import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, Matches } from 'class-validator';
import { PROVINSI, ROLE_LABELS, SATKER_LABELS, type Role, type SatkerTipe } from '../common/domain';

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
