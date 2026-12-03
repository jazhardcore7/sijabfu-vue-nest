import type { RequestHandler } from 'express';
import session from 'express-session';
import { isProduction, sessionSecret } from '../config/env';
import { SESSION_TTL_MS, type PrismaSessionStore } from './prisma-session.store';

export const SESSION_COOKIE = 'sijabfu.sid';

/** Server-side session, 120 minutes after the last request. */
export function sessionMiddleware(store: PrismaSessionStore): RequestHandler {
  return session({
    name: SESSION_COOKIE,
    secret: sessionSecret(),
    store,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction(),
      maxAge: SESSION_TTL_MS,
    },
  });
}
