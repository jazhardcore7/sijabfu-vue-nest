import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PUBLIC_KEY } from '../../common/decorators';
import type { AppRequest } from '../../common/http-types';
import { PrismaService } from '../../prisma/prisma.service';
import { AKUN_NONAKTIF } from '../auth.messages';
import { destroySession } from '../session';

/** Reads the user from the database on every request, so deactivation works at once (FR-USR-1). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AppRequest>();
    const { userId } = request.session;
    const user = userId ? await this.prisma.user.findUnique({ where: { id: userId } }) : null;
    if (!user) throw new UnauthorizedException('Sesi Anda telah berakhir. Silakan login kembali.');
    if (!user.isActive) {
      await destroySession(request);
      throw new UnauthorizedException({
        message: AKUN_NONAKTIF,
        errors: { nip: [AKUN_NONAKTIF] },
      });
    }

    request.user = user;
    return true;
  }
}
