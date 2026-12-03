import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { SsoModule } from '../sso/sso.module';
import { UsulanModule } from '../usulan/usulan.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { RolesGuard } from './guards/roles.guard';

@Module({
  imports: [
    SsoModule,
    UsulanModule,
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 5 }],
      errorMessage: 'Terlalu banyak percobaan login. Coba lagi dalam satu menit.',
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    // Global, in this order: signed in, then CSRF, then role
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
