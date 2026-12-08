import { isProduction } from '../config/env';
import { SsoDriverError } from './sso-provider';

/** Only "fake" drivers exist (PRD 13.1), and never in production. `sistem` names it in the error. */
export function assertFakeDriver(name: string | undefined, sistem = 'SSO/SIMPEG'): void {
  const driver = name || 'fake';
  if (driver !== 'fake') throw new SsoDriverError(`Driver "${driver}" belum dikonfigurasi.`);
  if (isProduction()) {
    throw new SsoDriverError(`Driver ${sistem} "fake" tidak diizinkan di production.`);
  }
}
