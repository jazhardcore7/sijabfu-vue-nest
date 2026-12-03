import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AppRequest } from './http-types';

/** PRD 7: 20 uploads per minute per user, one counter for all upload routes. */
@Injectable()
export class UploadThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: AppRequest): Promise<string> {
    return Promise.resolve(String(request.user?.id ?? request.ip));
  }

  protected override generateKey(_context: unknown, tracker: string): string {
    return `uploads|${tracker}`;
  }

  protected override getErrorMessage(): Promise<string> {
    return Promise.resolve('Terlalu banyak unggahan. Coba lagi dalam satu menit.');
  }
}
