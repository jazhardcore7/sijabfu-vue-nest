import { IsIn, IsOptional, Matches, type ValidationArguments } from 'class-validator';
import { JABATAN_FUNGSIONAL, JENIS_USULAN } from '../../common/domain';
import { RequiredText } from '../../common/text.decorators';

function RequiredChoice(label: string, values: readonly string[]) {
  return IsIn(values, {
    message: ({ value }: ValidationArguments) =>
      value ? `${label} tidak valid.` : `${label} wajib dipilih.`,
  });
}

/** FR-PU-2. Name, NIP and email are not here: they come from the pegawai's own row. */
export class UsulanFormDto {
  @IsOptional()
  @IsIn(['simpan', 'kirim'], { message: 'Aksi tidak valid.' })
  aksi?: 'simpan' | 'kirim';

  @RequiredText('Nomor Surat', 200)
  nomorSurat!: string;

  @RequiredText('Hal Surat', 300)
  halSurat!: string;

  @RequiredText('Satuan Kerja', 200)
  satuanKerja!: string;

  @RequiredChoice('Jabatan Fungsional', JABATAN_FUNGSIONAL)
  jabatanFungsional!: string;

  @RequiredChoice('Jenis Usulan', JENIS_USULAN)
  jenisUsulan!: string;
}

/** A new proposal by an Admin Satker (FR-SATKER-8). The form is multipart, so the id is text. */
export class SatkerUsulanDto extends UsulanFormDto {
  @Matches(/^\d{1,9}$/, { message: 'Pegawai wajib dipilih.' })
  pegawaiId!: string;
}
