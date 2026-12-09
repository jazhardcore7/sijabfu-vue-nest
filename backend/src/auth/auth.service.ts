import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from 'argon2';
import { ROLE_LABELS, type Role } from '../common/domain';
import { fieldError } from '../common/errors';
import { authLocalEnabled } from '../config/env';
import type { User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FAKE_DIRECTORY } from '../sso/fake-directory';
import { assertFakeDriver } from '../sso/fake-driver';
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

/** An account offered on the login page while the fake SSO driver is active. */
export interface DemoAccount {
  nip: string;
  name: string;
  role: Role;
  roleLabel: string;
  jabatan: string | null;
  unitKerja: string | null;
}

/** How many accounts per role the login page offers. */
const DEMO_PER_ROLE = 3;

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

  /**
   * Active accounts from the fake SSO directory, a few per role, for one-click login on the login
   * page. Empty unless the fake SSO driver may run, so never in production.
   */
  async demoAccounts(): Promise<DemoAccount[]> {
    try {
      assertFakeDriver(process.env.SSO_DRIVER);
    } catch {
      return [];
    }
    const order = FAKE_DIRECTORY.map((p) => p.nip);
    const users = await this.prisma.user.findMany({
      where: { nip: { in: order }, isActive: true },
    });
    users.sort((a, b) => order.indexOf(a.nip) - order.indexOf(b.nip));

    const roles = Object.keys(ROLE_LABELS) as Role[];
    return roles.flatMap((role) =>
      users
        .filter((u) => u.role === role)
        .slice(0, DEMO_PER_ROLE)
        .map((u) => ({
          nip: u.nip,
          name: u.name,
          role,
          roleLabel: ROLE_LABELS[role],
          jabatan: u.jabatan,
          unitKerja: u.unitKerja,
        })),
    );
  }
}
