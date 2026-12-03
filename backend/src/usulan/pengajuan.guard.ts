import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AppRequest } from '../common/http-types';
import { UsulanPolicy } from './usulan.policy';

/** FR-SATKER-6: runs before the body is read, so a refused user's files are never stored. */
@Injectable()
export class PengajuanGuard implements CanActivate {
  constructor(private readonly policy: UsulanPolicy) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context.switchToHttp().getRequest<AppRequest>();
    const denied = user ? await this.policy.submitDenied(user) : null;
    if (denied) throw new ForbiddenException(denied);
    return true;
  }
}
