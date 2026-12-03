import { Transform } from 'class-transformer';
import { IsIn, ValidateBy, type ValidationArguments } from 'class-validator';
import { KATEGORI_REGULASI } from '../common/domain';
import { RequiredText } from '../common/text.decorators';

export const TAHUN_MIN = 1945;

/** Next year in Asia/Jakarta (UTC+7, no daylight saving). */
export function tahunMax(now = new Date()): number {
  return new Date(now.getTime() + 7 * 3_600_000).getUTCFullYear() + 1;
}

/** FR-REG-2. The form is multipart, so the year is text. */
export class RegulasiDto {
  @RequiredText('Judul', 300)
  judul!: string;

  @IsIn(KATEGORI_REGULASI, {
    message: ({ value }: ValidationArguments) =>
      value ? 'Kategori tidak dikenal.' : 'Kategori wajib dipilih.',
  })
  kategori!: string;

  @RequiredText('Nomor peraturan', 200)
  nomor!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' && /^\s*\d{1,9}\s*$/.test(value) ? Number(value) : value,
  )
  @ValidateBy({
    name: 'tahun',
    validator: {
      validate: (value) =>
        Number.isInteger(value) && Number(value) >= TAHUN_MIN && Number(value) <= tahunMax(),
      defaultMessage: (args) =>
        [undefined, null, ''].includes(args?.value as string)
          ? 'Tahun wajib diisi.'
          : `Tahun harus antara ${TAHUN_MIN} dan ${tahunMax()}.`,
    },
  })
  tahun!: number;
}
