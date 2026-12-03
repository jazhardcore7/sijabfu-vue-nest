import { IsNotEmpty, IsString } from 'class-validator';

const NIP_KOSONG = { message: 'Silahkan masukkan NIP Anda.' };
const PASSWORD_KOSONG = { message: 'Silahkan masukkan Password Anda.' };

export class LoginDto {
  @IsString(NIP_KOSONG)
  @IsNotEmpty(NIP_KOSONG)
  nip!: string;

  @IsString(PASSWORD_KOSONG)
  @IsNotEmpty(PASSWORD_KOSONG)
  password!: string;
}
