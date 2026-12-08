import { IsIn } from 'class-validator';
import { OptionalText } from '../common/text.decorators';

/** Review of a yearly angka kredit report. Perbaikan needs a catatan. */
export class ReviewLaporanDto {
  @IsIn(['diterima', 'perbaikan'], { message: 'Pilih Diterima atau Perlu Perbaikan.' })
  hasil!: 'diterima' | 'perbaikan';

  @OptionalText('Catatan', 1000)
  catatan?: string | null;
}
