import { randomBytes } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, Public } from '../common/decorators';
import { fieldError } from '../common/errors';
import type { AppRequest } from '../common/http-types';
import { authLocalEnabled } from '../config/env';
import type { User } from '../generated/prisma/client';
import { SsoDriverError, type SsoProvider } from '../sso/sso-provider';
import { SsoService } from '../sso/sso.service';
import { AuthService, type AuthUser, type DemoAccount } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LoginThrottlerGuard } from './guards/login-throttler.guard';
import { csrfToken, destroySession, sameSecret, startUserSession } from './session';
import { SESSION_COOKIE } from './session.middleware';

interface LoginResult {
  user: AuthUser;
  message: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sso: SsoService,
  ) {}

  @Public()
  @Get('csrf')
  csrf(@Req() request: AppRequest): { csrfToken: string } {
    return { csrfToken: csrfToken(request) };
  }

  @Public()
  @Get('config')
  config(): { localEnabled: boolean } {
    return { localEnabled: authLocalEnabled() };
  }

  /** Demo accounts for the login page; an empty list unless the fake SSO driver is active. */
  @Public()
  @Get('demo-accounts')
  async demoAccounts(): Promise<{ accounts: DemoAccount[] }> {
    return { accounts: await this.auth.demoAccounts() };
  }

  @Get('me')
  async me(@CurrentUser() user: User): Promise<{ user: AuthUser }> {
    return { user: await this.auth.present(user) };
  }

  @Public()
  @UseGuards(LoginThrottlerGuard)
  @Post('login')
  @HttpCode(200)
  async login(@Req() request: AppRequest, @Body() dto: LoginDto): Promise<LoginResult> {
    const user = await this.auth.loginLocal(dto.nip, dto.password);
    await startUserSession(request, user.id);

    const portal =
      user.role === 'tim_jf' || user.role === 'super_admin' || user.role === 'pimpinan'
        ? 'Dashboard Admin Pembinaan JF'
        : 'Portal Pembinaan JF BPS RI';
    return {
      user: await this.auth.present(user),
      message: `Selamat datang di ${portal}, ${user.name}`,
    };
  }

  @Post('logout')
  @HttpCode(200)
  async logout(
    @Req() request: AppRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ message: string }> {
    await destroySession(request);
    response.clearCookie(SESSION_COOKIE);
    return { message: 'Anda telah berhasil logout.' };
  }

  @Public()
  @Get('sso/redirect')
  ssoRedirect(@Req() request: AppRequest): { url: string } {
    const provider = this.ssoProvider();
    const state = randomBytes(30).toString('base64url');
    request.session.ssoState = state;
    return { url: provider.redirectUrl(state) };
  }

  /** A GET, as SSO providers call it; the one-time `state` protects it against forged requests. */
  @Public()
  @UseGuards(LoginThrottlerGuard)
  @Get('sso/callback')
  async ssoCallback(
    @Req() request: AppRequest,
    @Query() query: Record<string, unknown>,
  ): Promise<LoginResult> {
    const expected = request.session.ssoState;
    delete request.session.ssoState;
    if (!sameSecret(expected, query.state)) {
      throw fieldError('nip', 'Sesi login SSO tidak valid atau kedaluwarsa. Silakan coba lagi.');
    }

    const user = await this.auth.loginSso(this.ssoProvider().identityFromCallback(query));
    await startUserSession(request, user.id);
    return {
      user: await this.auth.present(user),
      message: `Selamat datang di SIGMA JF, ${user.name}`,
    };
  }

  private ssoProvider(): SsoProvider {
    try {
      return this.sso.provider();
    } catch (error) {
      if (error instanceof SsoDriverError) throw fieldError('nip', error.message);
      throw error;
    }
  }
}
