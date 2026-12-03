import { IsOptional, IsString } from 'class-validator';
import { OptionalText } from '../../common/text.decorators';

export class TetapkanDto {
  @OptionalText('Catatan', 1000)
  catatan?: string | null;
}

export class SelesaikanDto extends TetapkanDto {
  @OptionalText('Hasil UKOM', 1000)
  hasilUkom?: string | null;
}

/** The state machine checks the status and that there is a reason (FR-MON-5). */
export class RollbackDto {
  @IsOptional()
  @IsString({ message: 'Status tujuan tidak valid.' })
  keStatus?: string | null;

  @OptionalText('Alasan rollback', 1000)
  alasan?: string | null;
}
