import { promisify } from 'node:util';
import type { SessionData } from 'express-session';
import { PrismaSessionStore } from '../src/auth/prisma-session.store';
import { PrismaService } from '../src/prisma/prisma.service';

describe('PrismaSessionStore', () => {
  const prisma = new PrismaService();
  const store = new PrismaSessionStore(prisma);

  const session = (expires: Date, userId = 1) =>
    ({ cookie: { originalMaxAge: null, expires }, userId }) as SessionData;
  const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);
  const get = promisify<string, SessionData | null | undefined>(store.get.bind(store));
  const run = (work: (done: (error?: unknown) => void) => void) => promisify(work)();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('stores, overwrites and reads a session', async () => {
    expect(await get('a')).toBeNull();
    await run((done) => store.set('a', session(inMinutes(5)), done));
    await run((done) => store.set('a', session(inMinutes(5), 2), done));
    expect(await get('a')).toMatchObject({ userId: 2 });
  });

  it('ignores and removes an expired session', async () => {
    await run((done) => store.set('old', session(inMinutes(-1)), done));
    expect(await get('old')).toBeNull();
    expect(await prisma.session.findUnique({ where: { sid: 'old' } })).toBeNull();

    await run((done) => store.set('old2', session(inMinutes(-1)), done));
    await store.deleteExpired();
    expect(await prisma.session.findUnique({ where: { sid: 'old2' } })).toBeNull();
    expect(await get('a')).toMatchObject({ userId: 2 });
  });

  it('touch extends a session but does not bring back a destroyed one', async () => {
    await run((done) => store.set('b', session(inMinutes(1)), done));
    const later = inMinutes(60);
    await run((done) => store.touch('b', session(later), done));
    expect((await prisma.session.findUnique({ where: { sid: 'b' } }))?.expiresAt).toEqual(later);

    await run((done) => store.destroy('b', done));
    await run((done) => store.touch('b', session(later), done));
    expect(await get('b')).toBeNull();
  });

  it('passes database errors to the callback', async () => {
    const broken = new PrismaSessionStore({
      session: { findUnique: () => Promise.reject(new Error('db')) },
    } as unknown as PrismaService);
    const error = await new Promise((resolve) => broken.get('x', resolve));
    expect(error).toEqual(new Error('db'));
  });
});
