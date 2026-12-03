import { setTimeout as sleep } from 'node:timers/promises';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Transactions and other queries on the one SQLite connection', () => {
  const prisma = new PrismaService();

  // async, because a Prisma query starts only when it is awaited
  const write = async (sid: string) =>
    prisma.session.create({ data: { sid, data: '{}', expiresAt: new Date() } });
  const sids = async () => (await prisma.session.findMany()).map((s) => s.sid).sort();

  beforeEach(async () => {
    await prisma.session.deleteMany();
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('keeps a write of another request when the transaction rolls back', async () => {
    let other: Promise<unknown> | undefined;
    const refused = prisma.$transaction(async (tx) => {
      await tx.session.create({ data: { sid: 'tx', data: '{}', expiresAt: new Date() } });
      other = write('other');
      await sleep(50);
      throw new Error('refused');
    });

    await expect(refused).rejects.toThrow('refused');
    await other;
    expect(await sids()).toEqual(['other']);
  });

  it('shows other requests committed data only', async () => {
    let other: Promise<string[]> | undefined;
    const refused = prisma.$transaction(async (tx) => {
      await tx.session.create({ data: { sid: 'tx', data: '{}', expiresAt: new Date() } });
      other = sids();
      await sleep(50);
      throw new Error('refused');
    });

    await expect(refused).rejects.toThrow('refused');
    expect(await other).toEqual([]);
  });

  it('handles many transactions and writes at once', async () => {
    const numbers = Array.from({ length: 30 }, (_, i) => String(i).padStart(2, '0'));
    const transactions = numbers.map((n, i) =>
      prisma.$transaction(
        async (tx) => {
          await tx.session.create({ data: { sid: `tx${n}`, data: '{}', expiresAt: new Date() } });
          await tx.session.count();
          if (i % 2) throw new Error('refused');
        },
        { maxWait: 10_000 },
      ),
    );
    const writes = numbers.map((n) => write(`other${n}`));

    const results = await Promise.allSettled(transactions);
    await Promise.all(writes);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(15);
    expect(await sids()).toEqual([
      ...numbers.map((n) => `other${n}`),
      ...numbers.filter((_, i) => i % 2 === 0).map((n) => `tx${n}`),
    ]);
  });

  it('fails a transaction that uses the client instead of tx, and works again after it', async () => {
    const mistake = prisma.$transaction(
      async (tx) => {
        await prisma.session.count();
        await tx.session.count();
      },
      { timeout: 200 },
    );

    await expect(mistake).rejects.toMatchObject({ code: 'P2028' });
    await write('after');
    await prisma.$transaction(async (tx) => tx.session.count());
    expect(await sids()).toEqual(['after']);
  });
});
