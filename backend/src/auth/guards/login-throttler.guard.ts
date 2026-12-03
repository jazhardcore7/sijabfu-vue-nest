import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AppRequest } from '../../common/http-types';

/** FR-AUTH-4: one counter per NIP and IP, shared by local login and the SSO callback. */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: AppRequest): Promise<string> {
    const body = request.body as { nip?: unknown } | undefined;
    const nip = body?.nip ?? request.query.nip;
    const key = typeof nip === 'string' ? nip.trim().toLowerCase() : '';
    return Promise.resolve(`${key}|${request.ip}`);
  }

  protected override generateKey(_context: unknown, tracker: string): string {
    return `login|${tracker}`;
  }
}
