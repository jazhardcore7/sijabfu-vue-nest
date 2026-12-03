import { Injectable } from '@nestjs/common';
import { isProduction } from '../config/env';
import { FakeSsoProvider } from './fake-sso.provider';
import { SsoDriverError, type SsoProvider } from './sso-provider';

@Injectable()
export class SsoService {
  /** Resolved per call, so a wrong driver is shown on the login page instead of stopping the API. */
  provider(): SsoProvider {
    const driver = process.env.SSO_DRIVER || 'fake';
    if (driver !== 'fake') throw new SsoDriverError(`Driver "${driver}" belum dikonfigurasi.`);
    if (isProduction()) {
      throw new SsoDriverError('Driver SSO/SIMPEG "fake" tidak diizinkan di production.');
    }
    return new FakeSsoProvider();
  }
}
