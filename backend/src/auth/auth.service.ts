import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { ROLE_LABELS, type Role } from '../common/domain';
import { fieldError } from '../common/errors';
import { authLocalEnabled } from '../config/env';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { SsoIdentity } from '../sso/sso-provider';
import { UsulanPolicy } from '../usulan/usulan.policy';
import { AKUN_NONAKTIF } from './auth.messages';

export interface AuthUser {
  id: number;
  nip: string;
  name: string;
  role: Role;
  roleLabel: string;
  canSubmitUsulan: boolean;
  /** Reason shown instead of Pengajuan Usulan, when the user may not submit (FR-SATKER-6). */
  submitDenied: string | null;
}

@Injectable()
export class AuthService {
  // Verified when the NIP is unknown, so the response time does not reveal which NIPs exist
  private readonly dummyHash = hash(randomBytes(32));

  constructor(
    private readonly prisma: PrismaService,
    private readonly usulanPolicy: UsulanPolicy,
  ) {}

  /** FR-AUTH-3 */
  async loginLocal(nip: string, password: string): Promise<User> {
    if (!authLocalEnabled()) {
      throw fieldError(
        'nip',
        'Login dengan NIP dan password dinonaktifkan. Silakan gunakan LOGIN SSO.',
      );
    }

    const user = await this.prisma.user.findUnique({ where: { nip: nip.trim() } });
    const matches = await verify(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !matches) {
      throw fieldError(
        'nip',
        'NIP atau Password yang Anda masukkan tidak sesuai. Silahkan periksa kembali.',
      );
    }
    if (!user.isActive) throw fieldError('nip', AKUN_NONAKTIF);
    return user;
  }

  /** FR-AUTH-1: matched by NIP; never creates an account. */
  async loginSso(identity: SsoIdentity | null): Promise<User> {
    if (!identity) throw fieldError('nip', 'Login SSO gagal: identitas tidak diterima.');

    const user = await this.prisma.user.findUnique({ where: { nip: identity.nip } });
    if (!user) {
      throw fieldError(
        'nip',
        `NIP ${identity.nip} belum terdaftar di SIJABFU. Hubungi Super Admin.`,
      );
    }
    if (!user.isActive) throw fieldError('nip', AKUN_NONAKTIF);

    const { ssoId } = identity;
    if (!user.ssoId && ssoId && !(await this.prisma.user.findUnique({ where: { ssoId } }))) {
      return this.prisma.user.update({ where: { id: user.id }, data: { ssoId } });
    }
    return user;
  }

  async present(user: User): Promise<AuthUser> {
    const role = user.role as Role;
    const submitDenied = await this.usulanPolicy.submitDenied(user);
    return {
      id: user.id,
      nip: user.nip,
      name: user.name,
      role,
      roleLabel: ROLE_LABELS[role],
      canSubmitUsulan: submitDenied === null,
      submitDenied,
    };
  }
}
