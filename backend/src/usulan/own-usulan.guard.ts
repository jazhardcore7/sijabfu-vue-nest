import {
  createParamDecorator,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AppRequest } from '../common/http-types';
import type { Usulan } from '../generated/prisma/client';
import { SatkerService } from './satker.service';

type UsulanRequest = AppRequest & { usulan?: Usulan };

/**
 * FR-SATKER-11, FR-SATKER-12: `:id` must be a proposal this Admin Satker submitted. Runs before the
 * body is read, so the files of a refused user are never stored.
 */
@Injectable()
export class OwnUsulanGuard implements CanActivate {
  constructor(private readonly satker: SatkerService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<UsulanRequest>();
    if (!request.user) return false;
    request.usulan = await this.satker.ownUsulan(String(request.params.id), request.user);
    return true;
  }
}

/** The proposal that OwnUsulanGuard accepted. */
export const OwnUsulan = createParamDecorator((_: unknown, context: ExecutionContext): Usulan => {
  const { usulan } = context.switchToHttp().getRequest<UsulanRequest>();
  if (!usulan) throw new Error('@OwnUsulan() needs OwnUsulanGuard');
  return usulan;
});
