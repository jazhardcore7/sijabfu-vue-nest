import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { User } from '../generated/prisma/client';
import type { Role } from './domain';
import type { AppRequest } from './http-types';

export const PUBLIC_KEY = 'public';
/** Route that guests may call. Every other route needs a signed-in, active user. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Roles that may use the route or controller (FR-RBAC-1). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext): User => {
  const { user } = context.switchToHttp().getRequest<AppRequest>();
  if (!user) throw new Error('@CurrentUser() used on a @Public() route');
  return user;
});
