import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AppRequest } from '../../common/http-types';
import { sameSecret } from '../session';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AppRequest>();
    if (SAFE_METHODS.includes(request.method)) return true;
    if (sameSecret(request.session.csrfToken, request.headers['x-csrf-token'])) return true;
    throw new ForbiddenException('Token keamanan tidak valid. Muat ulang halaman, lalu coba lagi.');
  }
}
