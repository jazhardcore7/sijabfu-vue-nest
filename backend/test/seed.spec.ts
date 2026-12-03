import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verify } from 'argon2';
import { seed } from '../prisma/seed';
import { seedAccounts } from '../scripts/seed-accounts';
import { BERKAS_PERSYARATAN } from '../src/common/domain';
import { storageRoot } from '../src/config/env';
import { PrismaService } from '../src/prisma/prisma.service';
import { FAKE_DIRECTORY } from '../src/sso/fake-directory';
import { createTestApp, createUser, newAgent, ssoLogin, type TestApp } from './support/app';

describe('Seed data (PRD 6.3)', () => {
  let app: TestApp;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
    await seed(prisma);
    // Nine password hashes: about 1 second alone, close to 5 next to the other test files
  }, 30_000);
  afterEach(() => {
    process.env.NODE_ENV = 'test';
  });
  afterAll(async () => {
    await app.close();
  });

  it('creates the 9 demo accounts, the regulations and no known password', async () => {
    const users = await prisma.user.findMany();
    const count = (role: string) => users.filter((u) => u.role === role).length;
    expect(users).toHaveLength(9);
    expect([
      count('pegawai'),
      count('admin_satker'),
      count('tim_jf'),
      count('super_admin'),
    ]).toEqual([6, 1, 1, 1]);
    for (const user of users) expect(await verify(user.passwordHash, 'password')).toBe(false);

    const regulasi = await prisma.regulasi.findMany();
    expect(regulasi).toHaveLength(8);
    expect(regulasi.every((r) => r.filePath === null)).toBe(true);
  });

  it('has a fake directory of 10 people, two without a satker code', () => {
    expect(FAKE_DIRECTORY).toHaveLength(10);
    expect(FAKE_DIRECTORY.filter((p) => !p.satkerKode).map((p) => p.name)).toEqual([
      'Siti Rahmawati, S.Tr.Stat.',
      'Contoh Pegawai Tanpa Satker',
    ]);
  });

  it('gives Budi one proposal in verifikasi with eight dummy PDFs, and Siti none', async () => {
    const usulan = await prisma.usulan.findMany({ include: { berkas: true, user: true } });
    expect(usulan).toHaveLength(1);
    expect(usulan[0].user.name).toContain('Budi');
    expect(usulan[0].statusKey).toBe('verifikasi');
    expect(usulan[0].berkas.map((b) => b.jenisPersyaratan).sort()).toEqual(
      Object.keys(BERKAS_PERSYARATAN).sort(),
    );
    for (const berkas of usulan[0].berkas) {
      const content = readFileSync(join(storageRoot(), berkas.filePath));
      expect(content.length).toBe(berkas.size);
      expect(content.toString('latin1')).toMatch(/^%PDF-[\s\S]*DOKUMEN DUMMY/);
    }
  });

  it('can run again without duplicates or changed passwords', async () => {
    const before = await prisma.user.findMany();
    await seed(prisma);
    expect(await prisma.user.findMany()).toEqual(before);
    expect(await prisma.usulan.count()).toBe(1);
    expect(await prisma.regulasi.count()).toBe(8);
  });

  it('FR-AUTH-1 every seeded account signs in through the fake SSO', async () => {
    for (const user of await prisma.user.findMany()) {
      expect([user.nip, (await ssoLogin(newAgent(app), user.nip)).status]).toEqual([user.nip, 200]);
    }
  });

  it('seed:accounts writes a working password for each demo account only', async () => {
    const other = await createUser(app);
    const path = join(process.env.SIJABFU_TEST_DIR!, 'AKUN_UJI.md');

    expect(await seedAccounts(prisma, path)).toBe(9);

    const markdown = readFileSync(path, 'utf8');
    const rows = [...markdown.matchAll(/\| `(\d+)` \| `([A-Za-z0-9]{16})` \|/g)];
    expect(rows).toHaveLength(9);
    for (const [, nip, password] of rows) {
      const user = await prisma.user.findUniqueOrThrow({ where: { nip } });
      expect(await verify(user.passwordHash, password)).toBe(true);
    }
    expect(markdown).not.toContain(other.nip);
    expect(await prisma.user.findUnique({ where: { id: other.id } })).toEqual(other);
  });

  it('refuses both commands in production', async () => {
    process.env.NODE_ENV = 'production';
    const path = join(process.env.SIJABFU_TEST_DIR!, 'production.md');
    await expect(seed(prisma)).rejects.toThrow('production');
    await expect(seedAccounts(prisma, path)).rejects.toThrow('local/testing');
    expect(existsSync(path)).toBe(false);
  });
});
