import { Store, type SessionData } from 'express-session';
import type { PrismaService } from '../prisma/prisma.service';

export const SESSION_TTL_MS = 120 * 60 * 1000;

type Callback = (error?: unknown) => void;

/** express-session store on the Session table. */
export class PrismaSessionStore extends Store {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  override get(
    sid: string,
    callback: (error: unknown, session?: SessionData | null) => void,
  ): void {
    this.read(sid).then(
      (session) => callback(null, session),
      (error: unknown) => callback(error),
    );
  }

  override set(sid: string, session: SessionData, callback?: Callback): void {
    const row = { data: JSON.stringify(session), expiresAt: this.expiry(session) };
    this.run(
      this.prisma.session.upsert({ where: { sid }, create: { sid, ...row }, update: row }),
      callback,
    );
  }

  /** Only extends an existing row, so a slow request cannot bring back a destroyed session. */
  override touch(sid: string, session: SessionData, callback?: Callback): void {
    this.run(
      this.prisma.session.updateMany({
        where: { sid },
        data: { expiresAt: this.expiry(session) },
      }),
      callback,
    );
  }

  override destroy(sid: string, callback?: Callback): void {
    this.run(this.prisma.session.deleteMany({ where: { sid } }), callback);
  }

  async deleteExpired(): Promise<void> {
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  }

  private async read(sid: string): Promise<SessionData | null> {
    const row = await this.prisma.session.findUnique({ where: { sid } });
    if (!row) return null;
    if (row.expiresAt <= new Date()) {
      await this.prisma.session.deleteMany({ where: { sid } });
      return null;
    }
    return JSON.parse(row.data) as SessionData;
  }

  private expiry(session: SessionData): Date {
    return session.cookie.expires
      ? new Date(session.cookie.expires)
      : new Date(Date.now() + SESSION_TTL_MS);
  }

  private run(work: Promise<unknown>, callback?: Callback): void {
    work.then(
      () => callback?.(),
      (error: unknown) => callback?.(error),
    );
  }
}
