import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** Migrates one empty SQLite file; setup-file.ts copies it for each test file. Never dev.db. */
export default function globalSetup(): void {
  const dir = mkdtempSync(join(tmpdir(), 'sijabfu-test-'));
  process.env.SIJABFU_TEST_DIR = dir;
  process.env.DATABASE_URL = `file:${join(dir, 'template.db')}`;
  process.env.SESSION_SECRET = randomBytes(32).toString('hex');
  execSync('npx prisma migrate deploy', { cwd: resolve(__dirname, '..'), stdio: 'pipe' });
}
