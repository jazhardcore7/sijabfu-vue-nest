import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AppRequest } from '../common/http-types';

/** FR-CHAT-4: 30 messages per minute per user, one counter for Chat Box and Messenger. */
@Injectable()
export class ChatThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: AppRequest): Promise<string> {
    return Promise.resolve(String(request.user?.id ?? request.ip));
  }

  protected override generateKey(_context: unknown, tracker: string): string {
    return `chat|${tracker}`;
  }

  protected override getErrorMessage(): Promise<string> {
    return Promise.resolve('Terlalu banyak pesan. Coba lagi sebentar lagi.');
  }
}
