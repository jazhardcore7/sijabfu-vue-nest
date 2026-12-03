import { Injectable } from '@nestjs/common';
import { assertFakeDriver } from './fake-driver';
import { FakeSsoProvider } from './fake-sso.provider';
import type { SsoProvider } from './sso-provider';

@Injectable()
export class SsoService {
  /** Resolved per call, so a wrong driver is shown on the login page instead of stopping the API. */
  provider(): SsoProvider {
    assertFakeDriver(process.env.SSO_DRIVER);
    return new FakeSsoProvider();
  }
}
