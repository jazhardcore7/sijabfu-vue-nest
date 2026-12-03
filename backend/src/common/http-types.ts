import 'express-session';
import type { Request } from 'express';
import type { User } from '../generated/prisma/client';

declare module 'express-session' {
  interface SessionData {
    userId: number;
    csrfToken: string;
    ssoState: string;
  }
}

/** Request after AuthGuard: `user` is set on every route that is not @Public(). */
export type AppRequest = Request & { user?: User };
