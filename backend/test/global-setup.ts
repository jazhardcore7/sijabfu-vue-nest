import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** Tests run on their own migrated SQLite file, never on dev.db. */
export default function globalSetup(): void {
  const dir = mkdtempSync(join(tmpdir(), 'sijabfu-test-'));
  process.env.SIJABFU_TEST_DIR = dir;
  process.env.DATABASE_URL = `file:${join(dir, 'test.db')}`;
  execSync('npx prisma migrate deploy', { cwd: resolve(__dirname, '..'), stdio: 'pipe' });
}
