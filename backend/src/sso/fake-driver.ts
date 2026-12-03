import { isProduction } from '../config/env';
import { SsoDriverError } from './sso-provider';

/** Only the "fake" SSO and SIMPEG drivers exist (PRD 13.1), and never in production. */
export function assertFakeDriver(name: string | undefined): void {
  const driver = name || 'fake';
  if (driver !== 'fake') throw new SsoDriverError(`Driver "${driver}" belum dikonfigurasi.`);
  if (isProduction()) {
    throw new SsoDriverError('Driver SSO/SIMPEG "fake" tidak diizinkan di production.');
  }
}
