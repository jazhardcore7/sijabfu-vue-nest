import { Transform } from 'class-transformer';
import { Length, type ValidationArguments } from 'class-validator';

export const PESAN_MAX = 2000;

/** FR-CHAT-4 */
export class PesanDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @Length(1, PESAN_MAX, {
    message: ({ value }: ValidationArguments) =>
      typeof value === 'string' && value !== ''
        ? `Pesan maksimal ${PESAN_MAX} karakter.`
        : 'Pesan tidak boleh kosong.',
  })
  body!: string;
}
