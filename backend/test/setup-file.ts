import { randomUUID } from 'node:crypto';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

// Own database and upload folder per test file, so files can run in parallel
const dir = process.env.SIJABFU_TEST_DIR!;
const id = randomUUID();
copyFileSync(join(dir, 'template.db'), join(dir, `${id}.db`));
process.env.DATABASE_URL = `file:${join(dir, `${id}.db`)}`;
process.env.STORAGE_DIR = join(dir, `storage-${id}`);
