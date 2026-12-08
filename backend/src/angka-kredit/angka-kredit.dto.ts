import { OptionalText } from '../common/text.decorators';

/** Pelaporan Angka Kredit. The proof is the multipart file `bukti`. */
export class LaporanAngkaKreditDto {
  @OptionalText('Catatan', 1000)
  catatan?: string;
}
