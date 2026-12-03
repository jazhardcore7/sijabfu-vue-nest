export const INTENDED_KEY = 'sijabfu-intended';

/** Page to open after login. Only paths inside this app are accepted. */
export function intendedPath(value: unknown): string {
  if (typeof value !== 'string') return '/dashboard';
  return /^\/(?![/\\])/.test(value) ? value : '/dashboard';
}
