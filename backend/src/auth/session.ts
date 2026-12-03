import { randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { AppRequest } from '../common/http-types';

/** CSRF token bound to the session; a new session means a new token. */
export function csrfToken(request: AppRequest): string {
  request.session.csrfToken ??= randomBytes(32).toString('base64url');
  return request.session.csrfToken;
}

/** Constant-time comparison that refuses missing values. */
export function sameSecret(expected: string | undefined, given: unknown): boolean {
  if (!expected || typeof given !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Signs the user in on a fresh session ID, with a fresh CSRF token. */
export async function startUserSession(request: AppRequest, userId: number): Promise<void> {
  await promisify(request.session.regenerate.bind(request.session))();
  request.session.userId = userId;
  csrfToken(request);
}

export async function destroySession(request: AppRequest): Promise<void> {
  await promisify(request.session.destroy.bind(request.session))();
}
