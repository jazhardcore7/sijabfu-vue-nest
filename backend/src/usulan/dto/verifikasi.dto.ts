import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, ValidateNested } from 'class-validator';
import { OptionalText } from '../../common/text.decorators';

class PemeriksaanBerkasDto {
  /** UsulanBerkas.id */
  @IsInt({ message: 'Berkas tidak valid.' })
  id!: number;

  /** Missing or null: not marked. */
  @IsOptional()
  @IsIn(['sesuai', 'perlu_perbaikan'], { message: 'Hasil pemeriksaan tidak valid.' })
  hasil?: 'sesuai' | 'perlu_perbaikan' | null;

  @OptionalText('Catatan berkas', 1000)
  catatan?: string | null;
}

/** FR-VB-3 */
export class PemeriksaanDto {
  @IsArray({ message: 'Pemeriksaan wajib diisi.' })
  @ValidateNested({ each: true, message: 'Pemeriksaan tidak valid.' })
  @Type(() => PemeriksaanBerkasDto)
  pemeriksaan!: PemeriksaanBerkasDto[];
}

/** FR-VB-4 */
export class KeputusanDto {
  @IsIn(['ms', 'tms'], { message: 'Pilih keputusan MS atau TMS.' })
  hasil!: 'ms' | 'tms';

  @OptionalText('Catatan', 1000)
  catatan?: string | null;
}
